# Tests

pytest integration tests for the backend API.

## Run
```bash
cd backend
pip install -r requirements.txt
pytest ../tests/ -v
```

Tests hit the live FastAPI app via `httpx.AsyncClient` — no mocking.
