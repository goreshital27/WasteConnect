from datetime import UTC, datetime, timedelta
from decimal import Decimal

from app.core.security import hash_password
from app.modules.auth.models import User
from app.modules.catalog.models import WasteCategory
from app.modules.listings.models import Listing
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session


def test_stats_rate_card_and_impact(client: TestClient, db_session: Session) -> None:
    # Check rate card endpoint returns list
    rc_res = client.get("/stats/rate-card")
    assert rc_res.status_code == 200
    rc_body = rc_res.json()
    assert rc_body["code"] == "SUCCESS"
    assert isinstance(rc_body["data"], list)

    # Check impact endpoint returns total kg
    imp_res = client.get("/stats/impact")
    assert imp_res.status_code == 200
    imp_body = imp_res.json()
    assert imp_body["code"] == "SUCCESS"
    assert "total_diverted_kg" in imp_body["data"]
    assert "orders_diverted_count" in imp_body["data"]


def test_rate_card_and_listings_exclude_expired_and_non_open(
    client: TestClient, db_session: Session
) -> None:
    seller = User(
        name="Stats Seller",
        email="stats.seller@example.com",
        phone="9820012345",
        password_hash=hash_password("Password123!"),
        role="business",
        area="Baner",
        pincode="411045",
    )
    cat = WasteCategory(
        code="rate_card_wet",
        name="Rate Card Test Organic",
        unit="kg",
        stream="wet",
        allows_zero_or_negative_price=True,
        expiry_hours=24,
        is_active=True,
    )
    db_session.add_all([seller, cat])
    db_session.flush()

    now = datetime.now(UTC)
    # Two valid open unexpired listings: prices 20.00 and 40.00 -> avg 30.00
    valid_1 = Listing(
        seller_id=seller.id,
        category_id=cat.id,
        title="Valid Open Lot 1",
        quantity_kg=Decimal("10.000"),
        price_per_kg=Decimal("20.00"),
        is_negotiable=True,
        area="Baner",
        pincode="411045",
        status="open",
        expires_at=now + timedelta(hours=10),
    )
    valid_2 = Listing(
        seller_id=seller.id,
        category_id=cat.id,
        title="Valid Open Lot 2",
        quantity_kg=Decimal("30.000"),
        price_per_kg=Decimal("40.00"),
        is_negotiable=True,
        area="Baner",
        pincode="411045",
        status="open",
        expires_at=None,
    )
    # Expired listing (should NOT affect rate card avg/min/max or default GET /listings)
    expired_lot = Listing(
        seller_id=seller.id,
        category_id=cat.id,
        title="Expired Outlier Lot",
        quantity_kg=Decimal("100.000"),
        price_per_kg=Decimal("900.00"),
        is_negotiable=False,
        area="Baner",
        pincode="411045",
        status="open",
        expires_at=now - timedelta(hours=2),
    )
    # Sold and cancelled listings (should NOT affect rate card or default GET /listings)
    sold_lot = Listing(
        seller_id=seller.id,
        category_id=cat.id,
        title="Sold Outlier Lot",
        quantity_kg=Decimal("50.000"),
        price_per_kg=Decimal("600.00"),
        is_negotiable=False,
        area="Baner",
        pincode="411045",
        status="sold",
        expires_at=now + timedelta(hours=10),
    )
    cancelled_lot = Listing(
        seller_id=seller.id,
        category_id=cat.id,
        title="Cancelled Outlier Lot",
        quantity_kg=Decimal("50.000"),
        price_per_kg=Decimal("500.00"),
        is_negotiable=False,
        area="Baner",
        pincode="411045",
        status="cancelled",
        expires_at=None,
    )
    db_session.add_all([valid_1, valid_2, expired_lot, sold_lot, cancelled_lot])
    db_session.commit()

    # Default GET /listings returns only the 2 open unexpired listings
    list_res = client.get("/listings", params={"category": "rate_card_wet"})
    assert list_res.status_code == 200
    titles = {item["title"] for item in list_res.json()["data"]}
    assert titles == {"Valid Open Lot 1", "Valid Open Lot 2"}

    # GET /stats/rate-card computes min=20.00, avg=30.00, max=40.00, count=2, total=40.000
    rc_res = client.get("/stats/rate-card")
    assert rc_res.status_code == 200
    entry = next(c for c in rc_res.json()["data"] if c["code"] == "rate_card_wet")
    assert entry["listing_count"] == 2
    assert Decimal(str(entry["min_price_per_kg"])) == Decimal("20.00")
    assert Decimal(str(entry["avg_price_per_kg"])) == Decimal("30.00")
    assert Decimal(str(entry["max_price_per_kg"])) == Decimal("40.00")
    assert Decimal(str(entry["total_quantity_kg"])) == Decimal("40.000")
