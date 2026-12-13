from decimal import Decimal
from uuid import UUID

from app.core.security import create_access_token, hash_password
from app.modules.admin.models import VerificationEvent
from app.modules.auth.models import User
from app.modules.catalog.models import WasteCategory
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session


def _register_user(client: TestClient, email: str, role: str) -> tuple[str, str]:
    res = client.post(
        "/auth/register",
        json={
            "name": f"User {role}",
            "email": email,
            "phone": "9820099111",
            "password": "Password123!",
            "role": role,
            "area": "Kothrud",
            "pincode": "411038",
        },
    )
    assert res.status_code == 201
    data = res.json()["data"]
    return data["user"]["id"], data["access_token"]


def _create_admin(db: Session) -> tuple[User, str]:
    admin = User(
        name="Test Platform Admin",
        email="admin.test@example.com",
        phone="9820000099",
        password_hash=hash_password("Password123!"),
        role="individual",
        area="Pune HQ",
        pincode="411001",
        is_platform_admin=True,
        verification_status="verified",
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    token = create_access_token({"sub": str(admin.id), "role": admin.role, "email": admin.email})
    return admin, token


def test_unverified_reseller_blocked_then_approved_by_admin(
    client: TestClient, db_session: Session
) -> None:
    cat = WasteCategory(code="admin_paper", name="Paper Test", unit="kg", stream="dry")
    db_session.add(cat)
    db_session.commit()

    _, token_indiv = _register_user(client, "indiv.ok@test.com", "individual")
    reseller_id, token_reseller = _register_user(client, "reseller.unv@test.com", "reseller")
    _, token_admin = _create_admin(db_session)

    # 1. Individual can list immediately without verification
    indiv_list = client.post(
        "/listings",
        json={
            "category_id": str(cat.id),
            "title": "Household Newspapers",
            "quantity_kg": "20.0",
            "price_per_kg": "14.00",
            "area": "Kothrud",
            "pincode": "411038",
        },
        headers={"Authorization": f"Bearer {token_indiv}"},
    )
    assert indiv_list.status_code == 201
    indiv_listing_id = indiv_list.json()["data"]["id"]

    # 2. Unverified reseller is blocked from listings & offers -> 403 VERIFICATION_REQUIRED
    blocked_list = client.post(
        "/listings",
        json={
            "category_id": str(cat.id),
            "title": "Reseller Bulk Paper",
            "quantity_kg": "200.0",
            "price_per_kg": "15.00",
            "area": "Kothrud",
            "pincode": "411038",
        },
        headers={"Authorization": f"Bearer {token_reseller}"},
    )
    assert blocked_list.status_code == 403
    assert blocked_list.json()["code"] == "VERIFICATION_REQUIRED"

    blocked_offer = client.post(
        f"/listings/{indiv_listing_id}/offers",
        json={"quantity_kg": "20.0", "price_per_kg": "13.50"},
        headers={"Authorization": f"Bearer {token_reseller}"},
    )
    assert blocked_offer.status_code == 403
    assert blocked_offer.json()["code"] == "VERIFICATION_REQUIRED"

    # 3. Reseller submits verification request -> status becomes pending + audit event logged
    sub_res = client.post(
        "/verification/request",
        json={"business_name": "Kothrud Scrap Co", "id_number": "UDYAM-MH-26-999"},
        headers={"Authorization": f"Bearer {token_reseller}"},
    )
    assert sub_res.status_code == 200
    assert sub_res.json()["data"]["verification_status"] == "pending"

    # Still blocked while pending
    still_blocked = client.post(
        "/listings",
        json={
            "category_id": str(cat.id),
            "title": "Reseller Bulk Paper",
            "quantity_kg": "200.0",
            "price_per_kg": "15.00",
            "area": "Kothrud",
            "pincode": "411038",
        },
        headers={"Authorization": f"Bearer {token_reseller}"},
    )
    assert still_blocked.status_code == 403

    # 4. Admin lists pending requests and sees reseller
    queue_res = client.get(
        "/admin/verifications",
        headers={"Authorization": f"Bearer {token_admin}"},
    )
    assert queue_res.status_code == 200
    assert any(u["id"] == reseller_id for u in queue_res.json()["data"]["requests"])

    # 5. Admin rejects first (testing reason required + rejection flow)
    no_reason = client.post(
        f"/admin/verifications/{reseller_id}/reject",
        json={"reason": ""},
        headers={"Authorization": f"Bearer {token_admin}"},
    )
    assert no_reason.status_code == 422

    rej_res = client.post(
        f"/admin/verifications/{reseller_id}/reject",
        json={"reason": "Unclear registration ID"},
        headers={"Authorization": f"Bearer {token_admin}"},
    )
    assert rej_res.status_code == 200
    assert rej_res.json()["data"]["verification_status"] == "rejected"

    # Reseller re-submits, then admin approves
    resub = client.post(
        "/verification/request",
        json={"business_name": "Kothrud Scrap Co", "id_number": "UDYAM-MH-26-VALID"},
        headers={"Authorization": f"Bearer {token_reseller}"},
    )
    assert resub.status_code == 200
    assert resub.json()["data"]["verification_status"] == "pending"

    app_res = client.post(
        f"/admin/verifications/{reseller_id}/approve",
        json={"reason": "Documents checked"},
        headers={"Authorization": f"Bearer {token_admin}"},
    )
    assert app_res.status_code == 200
    assert app_res.json()["data"]["verification_status"] == "verified"

    # 6. Now verified reseller can list and offer!
    ok_list = client.post(
        "/listings",
        json={
            "category_id": str(cat.id),
            "title": "Reseller Bulk Paper",
            "quantity_kg": "200.0",
            "price_per_kg": "15.00",
            "area": "Kothrud",
            "pincode": "411038",
        },
        headers={"Authorization": f"Bearer {token_reseller}"},
    )
    assert ok_list.status_code == 201
    assert ok_list.json()["data"]["seller"]["verification_status"] == "verified"

    ok_offer = client.post(
        f"/listings/{indiv_listing_id}/offers",
        json={"quantity_kg": "20.0", "price_per_kg": "14.00"},
        headers={"Authorization": f"Bearer {token_reseller}"},
    )
    assert ok_offer.status_code == 201

    # Verify audit trail has submit -> reject -> submit -> approve (4 events)
    events = (
        db_session.query(VerificationEvent)
        .filter(VerificationEvent.user_id == UUID(reseller_id))
        .all()
    )
    assert len(events) == 4


def test_non_admin_gets_403_on_all_admin_endpoints_and_admin_stats(
    client: TestClient, db_session: Session
) -> None:
    target_id, token_non_admin = _register_user(client, "nonadmin@test.com", "reseller")
    _, token_admin = _create_admin(db_session)

    # Non-admin blocked on every admin endpoint -> 403 ADMIN_REQUIRED
    for method, url, payload in (
        ("GET", "/admin/verifications", None),
        ("POST", f"/admin/verifications/{target_id}/approve", {"reason": "ok"}),
        ("POST", f"/admin/verifications/{target_id}/reject", {"reason": "bad"}),
        ("GET", "/admin/stats", None),
    ):
        res = client.request(
            method,
            url,
            json=payload,
            headers={"Authorization": f"Bearer {token_non_admin}"},
        )
        assert res.status_code == 403
        assert res.json()["code"] == "ADMIN_REQUIRED"

    # Admin can fetch GET /admin/stats
    stats_res = client.get(
        "/admin/stats",
        headers={"Authorization": f"Bearer {token_admin}"},
    )
    assert stats_res.status_code == 200
    stats = stats_res.json()["data"]
    assert "users_by_role" in stats
    assert stats["users_by_role"]["reseller"] >= 1
    assert "open_listings_count" in stats
    assert "orders_by_status" in stats
    assert Decimal(str(stats["total_diverted_kg"])) >= Decimal("0")
