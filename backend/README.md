# Backend

FastAPI application serving the CX Review Analysis API.

## Structure
- `main.py` — app entry point, CORS config, route registration
- `database.py` — SQLite init and connection helper
- `routers/` — route handlers (upload, analyze, results, analytics)
- `requirements.txt` — Python dependencies

## Run locally
```bash
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Requires `.env` at the project root with `ANTHROPIC_API_KEY` set.
