from decimal import ROUND_HALF_UP, Decimal
from typing import Any
from uuid import UUID

from app.core.security import decrypt_pickup_otp, verify_password
from app.modules.orders.models import Order, OrderStatusHistory, WeightRecord
from app.modules.orders.schemas import WeightRecordCreateRequest
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

VALID_TRANSITIONS: dict[str, list[str]] = {
    "confirmed": ["collected", "cancelled"],
    "collected": ["delivered"],
    "delivered": ["completed"],
    "completed": [],
    "cancelled": [],
}


class OrderService:
    @staticmethod
    def get_orders_for_user(db: Session, user_id: UUID) -> list[Order]:
        stmt = (
            select(Order)
            .where((Order.seller_id == user_id) | (Order.buyer_id == user_id))
            .order_by(Order.created_at.desc())
        )
        return list(db.scalars(stmt).all())

    @staticmethod
    def get_order_by_id(
        db: Session,
        order_id: UUID,
        user_id: UUID | None = None,
    ) -> Order:
        order = db.scalar(select(Order).where(Order.id == order_id))
        if not order:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "ORDER_NOT_FOUND", "detail": "Order not found"},
            )
        if user_id and order.seller_id != user_id and order.buyer_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"code": "FORBIDDEN", "detail": "Access to this order is forbidden"},
            )
        return order

    @staticmethod
    def record_weight(
        db: Session,
        order_id: UUID,
        user_id: UUID,
        req: WeightRecordCreateRequest,
    ) -> WeightRecord:
        order = OrderService.get_order_by_id(db, order_id, user_id)

        if order.status in ("completed", "cancelled"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "ORDER_CLOSED",
                    "detail": f"Cannot record weight for order in '{order.status}' status",
                },
            )

        # Ensure correct timing for stage
        if req.stage == "collection" and order.status not in ("confirmed", "collected"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "INVALID_STAGE_TIMING",
                    "detail": (
                        "Collection weight can only be recorded when "
                        "order is confirmed or collected"
                    ),
                },
            )
        if req.stage == "delivery" and order.status not in ("collected", "delivered"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "INVALID_STAGE_TIMING",
                    "detail": "Delivery weight can only be recorded after order is collected",
                },
            )

        # Check existing record for this stage (one write per stage only)
        existing = db.scalar(
            select(WeightRecord).where(
                WeightRecord.order_id == order_id,
                WeightRecord.stage == req.stage,
            )
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "WEIGHT_ALREADY_RECORDED",
                    "detail": (
                        f"Weight for '{req.stage}' stage has already been recorded "
                        "and cannot be overwritten"
                    ),
                },
            )

        record = WeightRecord(
            order_id=order_id,
            stage=req.stage,
            weight_kg=req.weight_kg,
            recorded_by_id=user_id,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return record

    @staticmethod
    def get_pickup_otp(db: Session, order_id: UUID, user_id: UUID) -> str:
        order = OrderService.get_order_by_id(db, order_id, user_id)
        if order.seller_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "FORBIDDEN",
                    "detail": "Only the seller of this order can view the pickup OTP",
                },
            )
        if order.status != "confirmed":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "INVALID_STATE",
                    "detail": "Pickup OTP is only visible while the order is confirmed",
                },
            )
        if not order.pickup_otp_encrypted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "OTP_NOT_FOUND", "detail": "Pickup OTP is not available"},
            )
        otp = decrypt_pickup_otp(order.pickup_otp_encrypted, order.id)
        if not otp:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail={"code": "OTP_ERROR", "detail": "Could not retrieve pickup OTP"},
            )
        return otp

    @staticmethod
    def transition_order_status(
        db: Session,
        order_id: UUID,
        user_id: UUID,
        target_status: str,
        pickup_otp: str | None = None,
    ) -> Order:
        order = OrderService.get_order_by_id(db, order_id, user_id)

        # Only the buyer moves it forward (or cancels while confirmed)
        if order.buyer_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "BUYER_ACTION_ONLY",
                    "detail": "Only the buyer can transition order status",
                },
            )

        current_status = order.status
        allowed_targets = VALID_TRANSITIONS.get(current_status, [])
        if target_status not in allowed_targets:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "INVALID_STATE_TRANSITION",
                    "detail": (
                        f"Cannot transition order from '{current_status}' "
                        f"to '{target_status}'"
                    ),
                },
            )

        # Validation checks for state transitions
        if target_status == "collected":
            has_collection_weight = any(w.stage == "collection" for w in order.weight_records)
            if not has_collection_weight:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "COLLECTION_WEIGHT_REQUIRED",
                        "detail": (
                            "Weight must be recorded at collection before moving to collected"
                        ),
                    },
                )
            otp_code = (pickup_otp or "").strip()
            if not otp_code:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "PICKUP_OTP_REQUIRED",
                        "detail": "4-digit pickup OTP from seller is required to mark collected",
                    },
                )
            if not order.pickup_otp_hash or not verify_password(otp_code, order.pickup_otp_hash):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "INVALID_PICKUP_OTP",
                        "detail": "Invalid pickup OTP code",
                    },
                )

        if target_status == "delivered":
            has_delivery_weight = any(w.stage == "delivery" for w in order.weight_records)
            if not has_delivery_weight:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "DELIVERY_WEIGHT_REQUIRED",
                        "detail": "Weight must be recorded at delivery before moving to delivered",
                    },
                )

        # Apply transition and clear recoverable OTP once past confirmed
        order.status = target_status
        if target_status in ("collected", "cancelled"):
            order.pickup_otp_encrypted = None

        history = OrderStatusHistory(
            order_id=order.id,
            from_status=current_status,
            to_status=target_status,
            changed_by_id=user_id,
        )
        db.add(history)

        db.commit()
        db.refresh(order)
        return order

    @staticmethod
    def enrich_order_dict(order: Order) -> dict[str, Any]:
        """Compute collection weight, delivery weight, difference, and >5% dispute flag."""
        collection_w: Decimal | None = None
        delivery_w: Decimal | None = None
        for w in order.weight_records:
            if w.stage == "collection":
                collection_w = w.weight_kg
            elif w.stage == "delivery":
                delivery_w = w.weight_kg

        diff_kg: Decimal | None = None
        diff_pct: Decimal | None = None
        disputed = False
        if collection_w is not None and delivery_w is not None:
            diff_kg = collection_w - delivery_w
            if collection_w > Decimal("0"):
                abs_diff = abs(diff_kg)
                diff_pct = (abs_diff * Decimal("100") / collection_w).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
                disputed = (abs_diff * Decimal("100")) > (Decimal("5") * collection_w)

        data = {
            "id": order.id,
            "offer_id": order.offer_id,
            "seller_id": order.seller_id,
            "buyer_id": order.buyer_id,
            "status": order.status,
            "created_at": order.created_at,
            "seller": order.seller,
            "buyer": order.buyer,
            "offer": order.offer,
            "weight_records": order.weight_records,
            "status_history": order.status_history,
            "collection_weight_kg": collection_w,
            "delivery_weight_kg": delivery_w,
            "weight_difference_kg": diff_kg,
            "weight_difference_percent": diff_pct,
            "disputed": disputed,
        }
        return data

    @staticmethod
    def count_orders_by_status(db: Session) -> dict[str, int]:
        counts = {
            "confirmed": 0,
            "collected": 0,
            "delivered": 0,
            "completed": 0,
            "cancelled": 0,
        }
        rows = db.execute(select(Order.status, func.count(Order.id)).group_by(Order.status)).all()
        for st, cnt in rows:
            counts[st] = int(cnt)
        return counts
