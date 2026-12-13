from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin
from sqlalchemy import Boolean, CheckConstraint, String
from sqlalchemy.orm import Mapped, mapped_column

VALID_ROLES = ("individual", "reseller", "aggregator", "recycler", "processor", "business")
VALID_VERIFICATION_STATUSES = ("unverified", "pending", "verified", "rejected")


class User(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('individual', 'reseller', 'aggregator', 'recycler', 'processor', 'business')",
            name="ck_users_role",
        ),
        CheckConstraint(
            "verification_status IN ('unverified', 'pending', 'verified', 'rejected')",
            name="ck_users_verification_status",
        ),
    )

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    area: Mapped[str] = mapped_column(String(100), nullable=False)
    pincode: Mapped[str] = mapped_column(String(10), nullable=False)
    is_platform_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    verification_status: Mapped[str] = mapped_column(
        String(20), default="unverified", nullable=False
    )
    verification_business_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    verification_id_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    verification_rejection_reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
