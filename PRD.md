# PRD — CX Review Thematic Analysis Tool

**Author:** Claude (acting as Senior PM)  
**Date:** 2026-04-07  
**Status:** Approved for build  
**Priority:** P2

---

## 1. Problem Statement

The Customer Experience team spends approximately 3 hours every week manually reading open-ended customer reviews exported from Zykrr and Excel, assigning each review a category and noting its sentiment. This process is slow, subjective, and inconsistent across team members — meaning the downstream analysis is built on unreliable foundations. We need a lightweight internal tool that ingests a CSV of reviews, uses AI to automatically assign a theme and sentiment to each one, and presents the aggregated results in a dashboard so the team can go straight to analysis without the manual triage step.

---

## 2. User Persona

**Name:** Avinash (and the CX team)  
**Role:** Business Analyst / Customer Experience Analyst  
**Technical level:** Comfortable with Excel and web tools; not a developer  
**Weekly workflow:**
1. Exports a CSV of new reviews from Zykrr or Excel
2. Reads each review and manually categorises it
3. Builds pivot tables to find themes and sentiment trends
4. Presents findings to stakeholders

**What they need from this tool:**
- Upload a CSV once and get back categorised, sentiment-tagged results
- See a summary chart without having to build one manually
- Trust that the AI labels are consistent week over week
- No login friction — internal tool, single team

---

## 3. Feature List & Acceptance Criteria

### F1 — CSV Upload
Users can upload a CSV file of customer reviews.

- **AC1.1:** Accepts `.csv` files with columns `review_id`, `product`, `review_text`, `date`
- **AC1.2:** Returns a unique `upload_id` and the count of rows parsed
- **AC1.3:** Rejects non-CSV files with a clear error message

### F2 — AI Analysis
Each review is analysed by Claude and tagged with a theme and sentiment.

- **AC2.1:** Every review receives exactly one theme from the valid set: `Product Quality`, `Efficacy`, `Taste/Smell`, `Packaging`, `Delivery`, `Customer Service`, `Pricing`, `Other`
- **AC2.2:** Every review receives exactly one sentiment: `Positive`, `Negative`, `Neutral`
- **AC2.3:** Every review receives 1–5 `key_phrases` extracted from the review text
- **AC2.4:** Analysis runs asynchronously; a status endpoint reflects progress

### F3 — Results View
Users can view the full list of analysed reviews.

- **AC3.1:** Results table shows `review_id`, `product`, `review_text`, `theme`, `sentiment`, `key_phrases`
- **AC3.2:** Results are filterable by theme and sentiment
- **AC3.3:** Results are exportable (nice-to-have, not blocking)

### F4 — Analytics Dashboard
Users can see aggregate stats for an upload.

- **AC4.1:** Bar or pie chart showing theme distribution (count per theme)
- **AC4.2:** Bar or pie chart showing sentiment breakdown (Positive / Negative / Neutral counts)
- **AC4.3:** Total review count displayed prominently

### F5 — Health Check
Simple endpoint to confirm the service is running.

- **AC5.1:** `GET /health` returns `{"status": "ok"}` with HTTP 200

---

## 4. Data Model

### `upload`
| Field | Type | Notes |
|---|---|---|
| `upload_id` | TEXT (UUID) | Primary key |
| `filename` | TEXT | Original CSV filename |
| `row_count` | INTEGER | Number of reviews parsed |
| `status` | TEXT | `pending`, `processing`, `complete`, `failed` |
| `created_at` | TIMESTAMP | |

### `review`
| Field | Type | Notes |
|---|---|---|
| `id` | INTEGER | Auto-increment primary key |
| `upload_id` | TEXT | Foreign key → `upload.upload_id` |
| `review_id` | TEXT | From CSV |
| `product` | TEXT | From CSV |
| `review_text` | TEXT | From CSV |
| `date` | TEXT | From CSV |
| `theme` | TEXT | Set by AI |
| `sentiment` | TEXT | Set by AI |
| `key_phrases` | TEXT | JSON array, set by AI |

---

## 5. API Contract

### `GET /health`
```
Response 200: { "status": "ok" }
```

### `POST /upload`
```
Request:  multipart/form-data, field "file" = CSV
Response 200: { "upload_id": "<uuid>", "count": <int> }
Response 400: { "error": "Invalid file type" }
```

### `POST /analyze/{upload_id}`
```
Response 202: { "upload_id": "<uuid>", "status": "processing" }
Response 404: { "error": "Upload not found" }
```

### `GET /results/{upload_id}`
```
Response 200: [
  {
    "review_id": "...",
    "product": "...",
    "review_text": "...",
    "date": "...",
    "theme": "Product Quality",
    "sentiment": "Positive",
    "key_phrases": ["great taste", "good quality"]
  },
  ...
]
Response 404: { "error": "Upload not found" }
```

### `GET /analytics/{upload_id}`
```
Response 200: {
  "total": <int>,
  "theme_distribution": { "Product Quality": 8, "Pricing": 3, ... },
  "sentiment_breakdown": { "Positive": 12, "Negative": 6, "Neutral": 12 }
}
Response 404: { "error": "Upload not found" }
```

---

## 6. Tech Stack Recommendation

| Layer | Choice | Justification |
|---|---|---|
| **Backend** | FastAPI (Python) | Native async, Pydantic validation, minimal boilerplate, best Anthropic SDK support |
| **Frontend** | React + Vite | Fast dev setup, Recharts for charts, wide ecosystem |
| **AI** | Anthropic SDK, `claude-sonnet-4-6` | Best in class for classification tasks; structured JSON output via prompt |
| **Database** | SQLite | Zero setup, sufficient for weekly batch sizes (<10k reviews), file-portable |
| **Infrastructure** | Docker Compose + nginx | Single-command local deployment; nginx serves frontend static build |
| **HTTP client** | axios | Handles multipart uploads cleanly in React |

---

## 7. Out of Scope

- **User authentication / access control** — single internal team, no login required
- **Real-time streaming** of analysis progress (polling is sufficient)
- **Multi-tenant / multi-team** support
- **Review editing** — the tool reads and classifies; humans don't correct AI labels in-app
- **Direct Zykrr integration** — CSV export is the agreed data handoff
- **Email / Slack notifications** on job completion
- **Historical comparison** across uploads (future phase)
- **Custom taxonomy / user-defined themes** (future phase)

---

## 8. Definition of Done

The tool is complete when all of the following are true:

- [ ] All 5 API endpoints exist and return the specified shapes
- [ ] Uploading `data/sample-reviews.csv` (30 rows) triggers analysis and returns 30 tagged results
- [ ] AI output matches the exact JSON contract (`theme`, `sentiment`, `key_phrases`)
- [ ] The eval script against `data/eval-reviews-labeled.csv` scores ≥ 80% theme accuracy
- [ ] The React dashboard renders theme distribution and sentiment breakdown charts
- [ ] `docker-compose up` starts both services with no manual steps beyond adding `.env`
- [ ] pytest integration tests pass against the running backend
- [ ] `ANTHROPIC_API_KEY` is loaded from `.env` and never hardcoded
