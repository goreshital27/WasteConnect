from datetime import datetime
from decimal import Decimal
from uuid import UUID

from app.modules.listings.schemas import SellerSummary
from pydantic import BaseModel, ConfigDict, Field


class VerificationSubmitRequest(BaseModel):
    business_name: str = Field(..., min_length=2, max_length=150)
    id_number: str = Field(..., min_length=3, max_length=100)


class VerificationApproveRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class VerificationRejectRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)


class VerificationEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    action: str
    reason: str | None = None
    actor_id: UUID
    created_at: datetime
    user: SellerSummary | None = None
    actor: SellerSummary | None = None


class AdminStatsResponse(BaseModel):
    users_by_role: dict[str, int]
    open_listings_count: int
    orders_by_status: dict[str, int]
    total_diverted_kg: Decimal
