"""
Integration tests for the CX Review Thematic Analysis API.

Run: pytest tests/test_api.py -v
Requires backend running at BASE_URL (default: http://localhost:8000).

These tests FAIL before the backend is implemented — that is expected.
"""

import os
import time
import pytest
import httpx

BASE_URL = os.getenv("BASE_URL", "http://localhost:8000")
SAMPLE_CSV = os.path.join(os.path.dirname(__file__), "..", "data", "sample-reviews.csv")
NOT_A_CSV = os.path.join(os.path.dirname(__file__), "..", "data", "not-a-csv.txt")

VALID_THEMES = {
    "Product Quality", "Efficacy", "Taste/Smell",
    "Packaging", "Delivery", "Customer Service", "Pricing", "Other"
}
VALID_SENTIMENTS = {"Positive", "Negative", "Neutral"}


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(scope="session")
def client():
    with httpx.Client(base_url=BASE_URL, timeout=120) as c:
        yield c


@pytest.fixture(scope="session")
def upload_id(client):
    """Upload the sample CSV once per session; return the upload_id."""
    with open(SAMPLE_CSV, "rb") as f:
        resp = client.post("/upload", files={"file": ("sample-reviews.csv", f, "text/csv")})
    assert resp.status_code == 200, f"Upload failed: {resp.text}"
    data = resp.json()
    assert "upload_id" in data
    return data["upload_id"]


@pytest.fixture(scope="session")
def analysed_upload_id(client, upload_id):
    """Trigger analysis and wait for completion; return the upload_id."""
    resp = client.post(f"/analyze/{upload_id}")
    assert resp.status_code == 202, f"Analyze trigger failed: {resp.text}"

    # Poll /results until all items have a theme assigned (max ~90 s)
    for _ in range(30):
        r = client.get(f"/results/{upload_id}")
        if r.status_code == 200:
            items = r.json()
            if items and all(item.get("theme") for item in items):
                return upload_id
        time.sleep(3)

    pytest.fail("Analysis did not complete within timeout")


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

def test_health(client):
    """GET /health returns 200 and {"status": "ok"}."""
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_upload_csv(client):
    """POST /upload with sample-reviews.csv returns upload_id and count=30."""
    with open(SAMPLE_CSV, "rb") as f:
        resp = client.post("/upload", files={"file": ("sample-reviews.csv", f, "text/csv")})
    assert resp.status_code == 200
    data = resp.json()
    assert "upload_id" in data, "Response missing upload_id"
    assert isinstance(data["upload_id"], str) and data["upload_id"], "upload_id must be non-empty string"
    assert "count" in data, "Response missing count"
    assert data["count"] == 30, f"Expected 30 rows, got {data['count']}"


def test_analyze_trigger(client, upload_id):
    """POST /analyze/{upload_id} returns 202 with status=processing."""
    resp = client.post(f"/analyze/{upload_id}")
    assert resp.status_code == 202
    data = resp.json()
    assert "upload_id" in data
    assert "status" in data
    assert data["status"] == "processing"


def test_analyze_and_results(client, analysed_upload_id):
    """After analysis, GET /results/{upload_id} returns 30 items with required fields."""
    resp = client.get(f"/results/{analysed_upload_id}")
    assert resp.status_code == 200
    items = resp.json()
    assert isinstance(items, list), "Results must be a list"
    assert len(items) == 30, f"Expected 30 results, got {len(items)}"

    for item in items:
        assert "review_id" in item and item["review_id"], "Missing review_id"
        assert "product" in item and item["product"], "Missing product"
        assert "review_text" in item and item["review_text"], "Missing review_text"
        assert "theme" in item and item["theme"], "Missing theme"
        assert item["theme"] in VALID_THEMES, f"Invalid theme: {item['theme']}"
        assert "sentiment" in item and item["sentiment"], "Missing sentiment"
        assert item["sentiment"] in VALID_SENTIMENTS, f"Invalid sentiment: {item['sentiment']}"
        assert "key_phrases" in item, "Missing key_phrases"
        assert isinstance(item["key_phrases"], list) and len(item["key_phrases"]) >= 1, \
            "key_phrases must be non-empty list"


def test_analytics(client, analysed_upload_id):
    """GET /analytics/{upload_id} returns total, theme_distribution, sentiment_breakdown."""
    resp = client.get(f"/analytics/{analysed_upload_id}")
    assert resp.status_code == 200
    data = resp.json()

    assert "total" in data and data["total"] > 0, "Missing or zero total"
    assert "theme_distribution" in data, "Missing theme_distribution"
    assert isinstance(data["theme_distribution"], dict) and len(data["theme_distribution"]) > 0, \
        "theme_distribution must be non-empty dict"
    assert "sentiment_breakdown" in data, "Missing sentiment_breakdown"
    assert isinstance(data["sentiment_breakdown"], dict) and len(data["sentiment_breakdown"]) > 0, \
        "sentiment_breakdown must be non-empty dict"

    # Totals should be consistent
    theme_total = sum(data["theme_distribution"].values())
    sentiment_total = sum(data["sentiment_breakdown"].values())
    assert theme_total == data["total"], \
        f"theme_distribution sum ({theme_total}) != total ({data['total']})"
    assert sentiment_total == data["total"], \
        f"sentiment_breakdown sum ({sentiment_total}) != total ({data['total']})"


def test_invalid_upload(client):
    """POST /upload with a non-CSV file returns 400."""
    # Create a minimal non-CSV payload (plain text / JSON)
    resp = client.post(
        "/upload",
        files={"file": ("report.pdf", b"%PDF-1.4 fake content", "application/pdf")},
    )
    assert resp.status_code == 400
    data = resp.json()
    assert "error" in data and data["error"], "400 response must include error message"


def test_results_not_found(client):
    """GET /results/{unknown_id} returns 404."""
    resp = client.get("/results/00000000-0000-0000-0000-000000000000")
    assert resp.status_code == 404
    assert "error" in resp.json()


def test_analytics_not_found(client):
    """GET /analytics/{unknown_id} returns 404."""
    resp = client.get("/analytics/00000000-0000-0000-0000-000000000000")
    assert resp.status_code == 404
    assert "error" in resp.json()


def test_analyze_not_found(client):
    """POST /analyze/{unknown_id} returns 404."""
    resp = client.post("/analyze/00000000-0000-0000-0000-000000000000")
    assert resp.status_code == 404
    assert "error" in resp.json()
