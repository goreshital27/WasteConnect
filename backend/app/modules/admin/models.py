from datetime import datetime
from uuid import UUID

from app.core.database import Base, UUIDPrimaryKeyMixin
from app.modules.auth.models import User
from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship


class VerificationEvent(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "verification_events"
    __table_args__ = (
        CheckConstraint(
            "action IN ('submit', 'approve', 'reject')",
            name="ck_verification_events_action",
        ),
    )

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )
    action: Mapped[str] = mapped_column(String(20), nullable=False)
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    actor_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    user: Mapped[User] = relationship("User", foreign_keys=[user_id], lazy="joined")
    actor: Mapped[User] = relationship("User", foreign_keys=[actor_id], lazy="joined")
