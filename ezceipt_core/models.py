from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

ConfidenceLevel = Literal["high", "medium", "low"]
ReceiptCategory = Literal[
    "Meals",
    "Travel",
    "Lodging",
    "Software",
    "Office Supplies",
    "Other",
]
FlagType = Literal[
    "duplicate",
    "unreadable",
    "missing_fields",
    "math_mismatch",
    "policy_violation",
]


class LineItem(BaseModel):
    description: str
    amount: float


class FieldConfidence(BaseModel):
    merchant: ConfidenceLevel = "low"
    date: ConfidenceLevel = "low"
    currency: ConfidenceLevel = "low"
    subtotal: ConfidenceLevel = "low"
    tax: ConfidenceLevel = "low"
    total: ConfidenceLevel = "low"


class ReceiptExtraction(BaseModel):
    merchant: Optional[str] = Field(
        default=None, description="Merchant or vendor name, or null if illegible."
    )
    date: Optional[str] = Field(
        default=None,
        description="Receipt date normalized to YYYY-MM-DD, or null if illegible/missing.",
    )
    currency: Optional[str] = Field(
        default=None,
        description="3-letter ISO 4217 currency code (e.g. USD, EUR, JPY, GBP), or null if unknown.",
    )
    subtotal: Optional[float] = Field(default=None)
    tax: Optional[float] = Field(default=None)
    total: Optional[float] = Field(default=None)
    category: ReceiptCategory = "Other"
    line_items: list[LineItem] = Field(default_factory=list)
    is_unreadable: bool = Field(
        default=False,
        description="True if the receipt is blurry, cropped, or damaged such that key values cannot be read reliably.",
    )
    extraction_notes: str = Field(
        default="",
        description="Brief note on language, legibility issues, or notable observations.",
    )
    confidence: FieldConfidence = Field(default_factory=FieldConfidence)


class ReceiptFlag(BaseModel):
    type: FlagType
    message: str


class SpendingPolicy(BaseModel):
    max_meal_amount: float = 75.0
    blocked_keywords: list[str] = Field(
        default_factory=lambda: ["alcohol", "wine", "beer", "cocktail"]
    )


class ReceiptRecord(BaseModel):
    id: str
    file_name: str
    mime_type: str
    file_bytes: bytes
    file_hash: str
    merchant: Optional[str] = None
    date: Optional[str] = None
    currency: Optional[str] = None
    subtotal: Optional[float] = None
    tax: Optional[float] = None
    total: Optional[float] = None
    category: ReceiptCategory = "Other"
    line_items: list[LineItem] = Field(default_factory=list)
    is_unreadable: bool = False
    extraction_notes: str = ""
    confidence: FieldConfidence = Field(default_factory=FieldConfidence)
    converted_total: Optional[float] = None
    exchange_rate: Optional[float] = None
    rate_date_used: Optional[str] = None
    target_currency: str = "USD"
    flags: list[ReceiptFlag] = Field(default_factory=list)
