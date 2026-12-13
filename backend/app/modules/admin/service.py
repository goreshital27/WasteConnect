from typing import Any
from uuid import UUID

from app.modules.admin.models import VerificationEvent
from app.modules.admin.schemas import VerificationSubmitRequest
from app.modules.auth.models import User
from app.modules.auth.service import AuthService
from app.modules.listings.service import ListingService
from app.modules.orders.service import OrderService
from app.modules.stats.service import StatsService
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session


class AdminService:
    @staticmethod
    def submit_verification_request(
        db: Session,
        user: User,
        req: VerificationSubmitRequest,
    ) -> User:
        if user.verification_status == "verified":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "ALREADY_VERIFIED",
                    "detail": "Account is already verified",
                },
            )
        if user.verification_status == "pending":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "VERIFICATION_ALREADY_PENDING",
                    "detail": "A verification request is already pending admin review",
                },
            )

        b_name = req.business_name.strip()
        id_num = req.id_number.strip()
        user.verification_status = "pending"
        user.verification_business_name = b_name
        user.verification_id_number = id_num
        user.verification_rejection_reason = None

        event = VerificationEvent(
            user_id=user.id,
            action="submit",
            reason=f"{b_name} | ID: {id_num}",
            actor_id=user.id,
        )
        db.add(event)
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def list_verification_requests(
        db: Session,
        status_filter: str = "pending",
    ) -> list[User]:
        return AuthService.list_users_by_verification_status(db, status_filter=status_filter)

    @staticmethod
    def list_verification_events(db: Session, limit: int = 50) -> list[VerificationEvent]:
        stmt = (
            select(VerificationEvent)
            .order_by(VerificationEvent.created_at.desc())
            .limit(limit)
        )
        return list(db.scalars(stmt).all())

    @staticmethod
    def approve_verification(
        db: Session,
        target_user_id: UUID,
        admin_user_id: UUID,
        reason: str | None = None,
    ) -> User:
        target = AuthService.get_user_by_id(db, target_user_id)
        if not target:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "USER_NOT_FOUND", "detail": "User not found"},
            )
        target.verification_status = "verified"
        target.verification_rejection_reason = None

        event = VerificationEvent(
            user_id=target.id,
            action="approve",
            reason=reason.strip() if reason else None,
            actor_id=admin_user_id,
        )
        db.add(event)
        db.commit()
        db.refresh(target)
        return target

    @staticmethod
    def reject_verification(
        db: Session,
        target_user_id: UUID,
        admin_user_id: UUID,
        reason: str,
    ) -> User:
        clean_reason = reason.strip()
        if not clean_reason:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "REJECTION_REASON_REQUIRED",
                    "detail": "A reason is required when rejecting a verification request",
                },
            )
        target = AuthService.get_user_by_id(db, target_user_id)
        if not target:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "USER_NOT_FOUND", "detail": "User not found"},
            )
        target.verification_status = "rejected"
        target.verification_rejection_reason = clean_reason

        event = VerificationEvent(
            user_id=target.id,
            action="reject",
            reason=clean_reason,
            actor_id=admin_user_id,
        )
        db.add(event)
        db.commit()
        db.refresh(target)
        return target

    @staticmethod
    def get_admin_stats(db: Session) -> dict[str, Any]:
        users_by_role = AuthService.count_users_by_role(db)
        open_listings_count = ListingService.count_open_listings(db)
        orders_by_status = OrderService.count_orders_by_status(db)
        impact = StatsService.get_impact_stats(db)
        return {
            "users_by_role": users_by_role,
            "open_listings_count": open_listings_count,
            "orders_by_status": orders_by_status,
            "total_diverted_kg": impact["total_diverted_kg"],
        }
