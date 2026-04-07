import os
import uuid
import json
import csv
import io
import asyncio
import logging
from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), '..', '.env'))

import groq
import aiosqlite
from fastapi import FastAPI, File, UploadFile, HTTPException, BackgroundTasks, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from database import init_db, DB_PATH

logger = logging.getLogger("uvicorn.error")

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
if not GROQ_API_KEY:
    raise RuntimeError("GROQ_API_KEY is not set in environment")

app = FastAPI(title="CX Review Analysis API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001"],
    allow_methods=["*"],
    allow_headers=["*"],
)

VALID_THEMES = {
    "Product Quality", "Efficacy", "Taste/Smell",
    "Packaging", "Delivery", "Customer Service", "Pricing", "Other"
}
VALID_SENTIMENTS = {"Positive", "Negative", "Neutral"}

SYSTEM_PROMPT = (
    "You are a customer review analyst. Classify each review into exactly one theme "
    "from: Product Quality, Efficacy, Taste/Smell, Packaging, Delivery, Customer Service, "
    "Pricing, Other. Classify sentiment as exactly one of: Positive, Negative, Neutral. "
    "Extract 1-2 key phrases. Respond only with valid JSON."
)

BATCH_PROMPT_TEMPLATE = (
    "Analyse the following customer reviews and return a JSON array. "
    "Each element must have exactly these fields: "
    "\"theme\" (one of: Product Quality, Efficacy, Taste/Smell, Packaging, Delivery, "
    "Customer Service, Pricing, Other), "
    "\"sentiment\" (one of: Positive, Negative, Neutral), "
    "\"key_phrases\" (array of 1-2 strings). "
    "Return ONLY a JSON array with {count} elements in the same order as the input. "
    "No markdown, no explanation.\n\nReviews:\n{reviews}"
)


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    detail = exc.detail
    if isinstance(detail, dict):
        body = detail
    else:
        body = {"error": detail}
    return JSONResponse(status_code=exc.status_code, content=body)


@app.on_event("startup")
async def startup():
    await init_db()


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get("/health")
def health():
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Upload
# ---------------------------------------------------------------------------

@app.post("/upload")
async def upload_csv(file: UploadFile = File(...)):
    filename = file.filename or ""
    if not filename.lower().endswith(".csv") and file.content_type not in ("text/csv", "application/csv"):
        raise HTTPException(status_code=400, detail={"error": "Invalid file type"})

    content = await file.read()

    try:
        text = content.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        rows = list(reader)
    except Exception:
        raise HTTPException(status_code=400, detail={"error": "Invalid file type"})

    if not rows:
        raise HTTPException(status_code=400, detail={"error": "CSV is empty"})

    required_cols = {"review_id", "product", "review_text", "date"}
    if not required_cols.issubset(set(rows[0].keys())):
        raise HTTPException(
            status_code=400,
            detail={"error": "CSV missing required columns: review_id, product, review_text, date"},
        )

    upload_id = str(uuid.uuid4())

    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT INTO upload (upload_id, filename, row_count, status) VALUES (?, ?, ?, ?)",
            (upload_id, filename, len(rows), "pending"),
        )
        await db.executemany(
            "INSERT INTO review (upload_id, review_id, product, review_text, date) VALUES (?, ?, ?, ?, ?)",
            [(upload_id, r["review_id"], r["product"], r["review_text"], r["date"]) for r in rows],
        )
        await db.commit()

    return {"upload_id": upload_id, "count": len(rows)}


# ---------------------------------------------------------------------------
# Analyse
# ---------------------------------------------------------------------------

async def _analyse_batch_async(reviews: list[dict]) -> list[dict]:
    """Call Groq async for a batch of reviews."""
    reviews_text = "\n".join(
        f"{i+1}. [{r['review_id']}] {r['review_text']}"
        for i, r in enumerate(reviews)
    )
    prompt = BATCH_PROMPT_TEMPLATE.format(count=len(reviews), reviews=reviews_text)

    client = groq.AsyncGroq(api_key=GROQ_API_KEY)
    message = await client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        max_tokens=2048,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ],
    )

    raw = message.choices[0].message.content.strip()
    # Strip markdown fences if present
    if raw.startswith("```"):
        raw = raw.split("```", 2)[1]
        if raw.startswith("json"):
            raw = raw[4:]
    raw = raw.strip()

    parsed = json.loads(raw)

    results = []
    for item in parsed:
        theme = item.get("theme", "Other")
        if theme not in VALID_THEMES:
            theme = "Other"
        sentiment = item.get("sentiment", "Neutral")
        if sentiment not in VALID_SENTIMENTS:
            sentiment = "Neutral"
        key_phrases = item.get("key_phrases", [])
        if not isinstance(key_phrases, list):
            key_phrases = [str(key_phrases)]
        results.append({"theme": theme, "sentiment": sentiment, "key_phrases": key_phrases})

    return results


async def _run_analysis(upload_id: str):
    """Background task: fetch reviews, call Claude in batches, store results."""
    try:
        async with aiosqlite.connect(DB_PATH) as db:
            db.row_factory = aiosqlite.Row
            await db.execute(
                "UPDATE upload SET status='processing' WHERE upload_id=?", (upload_id,)
            )
            await db.commit()

            cursor = await db.execute(
                "SELECT id, review_id, product, review_text FROM review WHERE upload_id=?",
                (upload_id,),
            )
            rows = await cursor.fetchall()

        BATCH_SIZE = 10
        all_rows = [dict(r) for r in rows]
        batches = [all_rows[i:i+BATCH_SIZE] for i in range(0, len(all_rows), BATCH_SIZE)]

        for batch in batches:
            results = await _analyse_batch_async(batch)
            async with aiosqlite.connect(DB_PATH) as db:
                for row, result in zip(batch, results):
                    await db.execute(
                        "UPDATE review SET theme=?, sentiment=?, key_phrases=? WHERE id=?",
                        (
                            result["theme"],
                            result["sentiment"],
                            json.dumps(result["key_phrases"]),
                            row["id"],
                        ),
                    )
                await db.commit()

        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute(
                "UPDATE upload SET status='complete' WHERE upload_id=?", (upload_id,)
            )
            await db.commit()

        logger.info(f"Analysis complete for upload {upload_id}")

    except Exception as e:
        logger.error(f"Analysis failed for upload {upload_id}: {e}", exc_info=True)
        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute(
                "UPDATE upload SET status='failed' WHERE upload_id=?", (upload_id,)
            )
            await db.commit()


@app.get("/status/{upload_id}")
async def status(upload_id: str):
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT status FROM upload WHERE upload_id=?", (upload_id,)
        )
        row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail={"error": "Upload not found"})
    return {"upload_id": upload_id, "status": row["status"]}


@app.post("/analyze/{upload_id}", status_code=202)
async def analyze(upload_id: str, background_tasks: BackgroundTasks):
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT upload_id FROM upload WHERE upload_id=?", (upload_id,)
        )
        row = await cursor.fetchone()

    if not row:
        raise HTTPException(status_code=404, detail={"error": "Upload not found"})

    background_tasks.add_task(_run_analysis, upload_id)
    return {"upload_id": upload_id, "status": "processing"}


# ---------------------------------------------------------------------------
# Results
# ---------------------------------------------------------------------------

@app.get("/results/{upload_id}")
async def results(upload_id: str):
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row

        cursor = await db.execute(
            "SELECT upload_id FROM upload WHERE upload_id=?", (upload_id,)
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail={"error": "Upload not found"})

        cursor = await db.execute(
            "SELECT review_id, product, review_text, date, theme, sentiment, key_phrases "
            "FROM review WHERE upload_id=?",
            (upload_id,),
        )
        rows = await cursor.fetchall()

    return [
        {
            "review_id": r["review_id"],
            "product": r["product"],
            "review_text": r["review_text"],
            "date": r["date"],
            "theme": r["theme"],
            "sentiment": r["sentiment"],
            "key_phrases": json.loads(r["key_phrases"]) if r["key_phrases"] else [],
        }
        for r in rows
    ]


# ---------------------------------------------------------------------------
# Analytics
# ---------------------------------------------------------------------------

@app.get("/analytics/{upload_id}")
async def analytics(upload_id: str):
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row

        cursor = await db.execute(
            "SELECT upload_id FROM upload WHERE upload_id=?", (upload_id,)
        )
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail={"error": "Upload not found"})

        cursor = await db.execute(
            "SELECT theme, sentiment FROM review WHERE upload_id=? AND theme IS NOT NULL",
            (upload_id,),
        )
        rows = await cursor.fetchall()

    theme_distribution: dict[str, int] = {}
    sentiment_breakdown: dict[str, int] = {}

    for r in rows:
        t = r["theme"]
        s = r["sentiment"]
        theme_distribution[t] = theme_distribution.get(t, 0) + 1
        sentiment_breakdown[s] = sentiment_breakdown.get(s, 0) + 1

    return {
        "total": len(rows),
        "theme_distribution": theme_distribution,
        "sentiment_breakdown": sentiment_breakdown,
    }
