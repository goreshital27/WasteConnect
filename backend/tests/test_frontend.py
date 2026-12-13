from fastapi.testclient import TestClient


def test_frontend_served(client: TestClient) -> None:
    res = client.get("/")
    assert res.status_code == 200
    assert "WasteConnect" in res.text
    assert "Recyclable" in res.text
    assert "listingDetailModal" in res.text
    assert "section-admin" in res.text
    assert "verificationPanel" in res.text


def test_static_js_served(client: TestClient) -> None:
    res = client.get("/static/app.js")
    assert res.status_code == 200
    assert "wasteconnect" in res.text.lower()
    assert "loadQuickRateStrip" in res.text
    assert "openListingDetailModal" in res.text
    assert "Weight Discrepancy Warning" in res.text
    assert "Order Status Timeline" in res.text
    assert "pickupOtp-" in res.text
    assert "loadAdminDashboard" in res.text
    assert "renderVerifiedBadge" in res.text
    assert "loadQuickRateStrip" in res.text

    css_res = client.get("/static/styles.css")
    assert css_res.status_code == 200
    assert "--bg-paper" in css_res.text

    track_res = client.get("/static/tracking.js")
    assert track_res.status_code == 200
    assert "fa-solid" not in track_res.text
    assert "bg-slate-" not in track_res.text
    assert "bg-emerald-" not in track_res.text
    assert "paper-card" in track_res.text
