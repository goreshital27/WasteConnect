from typing import Annotated, Any
from uuid import UUID

from app.core.database import get_db
from app.core.permissions.auth import get_current_user, require_platform_admin
from app.modules.admin.schemas import (
    AdminStatsResponse,
    VerificationApproveRequest,
    VerificationEventResponse,
    VerificationRejectRequest,
    VerificationSubmitRequest,
)
from app.modules.admin.service import AdminService
from app.modules.auth.models import User
from app.modules.auth.schemas import UserResponse
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

router = APIRouter(tags=["Admin & Verification"])


@router.post(
    "/verification/request",
    status_code=status.HTTP_200_OK,
    response_model=dict[str, Any],
)
def submit_verification(
    req: VerificationSubmitRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    user = AdminService.submit_verification_request(db, current_user, req)
    return {
        "code": "SUCCESS",
        "data": UserResponse.model_validate(user).model_dump(mode="json"),
    }


@router.get(
    "/admin/verifications",
    status_code=status.HTTP_200_OK,
    response_model=dict[str, Any],
)
def list_verifications(
    _admin: Annotated[User, Depends(require_platform_admin)],
    db: Annotated[Session, Depends(get_db)],
    status_filter: str = "pending",
) -> dict[str, Any]:
    users = AdminService.list_verification_requests(db, status_filter=status_filter)
    events = AdminService.list_verification_events(db)
    return {
        "code": "SUCCESS",
        "data": {
            "requests": [UserResponse.model_validate(u).model_dump(mode="json") for u in users],
            "events": [
                VerificationEventResponse.model_validate(e).model_dump(mode="json")
                for e in events
            ],
        },
    }


@router.post(
    "/admin/verifications/{user_id}/approve",
    status_code=status.HTTP_200_OK,
    response_model=dict[str, Any],
)
def approve_verification(
    user_id: UUID,
    admin: Annotated[User, Depends(require_platform_admin)],
    db: Annotated[Session, Depends(get_db)],
    req: VerificationApproveRequest | None = None,
) -> dict[str, Any]:
    reason = req.reason if req else None
    user = AdminService.approve_verification(db, user_id, admin.id, reason=reason)
    return {
        "code": "SUCCESS",
        "data": UserResponse.model_validate(user).model_dump(mode="json"),
    }


@router.post(
    "/admin/verifications/{user_id}/reject",
    status_code=status.HTTP_200_OK,
    response_model=dict[str, Any],
)
def reject_verification(
    user_id: UUID,
    req: VerificationRejectRequest,
    admin: Annotated[User, Depends(require_platform_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    user = AdminService.reject_verification(db, user_id, admin.id, reason=req.reason)
    return {
        "code": "SUCCESS",
        "data": UserResponse.model_validate(user).model_dump(mode="json"),
    }


@router.get(
    "/admin/stats",
    status_code=status.HTTP_200_OK,
    response_model=dict[str, Any],
)
def get_admin_stats(
    _admin: Annotated[User, Depends(require_platform_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    stats = AdminService.get_admin_stats(db)
    return {
        "code": "SUCCESS",
        "data": AdminStatsResponse.model_validate(stats).model_dump(mode="json"),
    }
