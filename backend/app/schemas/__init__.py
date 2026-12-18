"""
Pydantic schemas for request/response validation.
"""

from datetime import date, datetime
from typing import Optional, List, Dict
from pydantic import BaseModel, EmailStr, Field, ConfigDict, model_validator, field_validator

from app.auth import normalize_phone


# ── Auth Schemas ─────────────────────────────────────────────────

class UserCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    phone: str = Field(..., min_length=7, max_length=24)
    password: str = Field(..., min_length=6, max_length=100)
    role: str = Field(default="farmer", pattern="^(farmer|researcher)$")

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return normalize_phone(v)


class UserLogin(BaseModel):
    identifier: Optional[str] = None
    email: Optional[str] = None
    password: str = Field(..., min_length=1)

    @model_validator(mode="after")
    def ensure_identifier(self):
        ident = (self.identifier or self.email or "").strip()
        if not ident:
            raise ValueError("Email or phone number is required")
        self.identifier = ident
        return self


class UserUpdate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=24)

    @field_validator("phone")
    @classmethod
    def validate_optional_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not v.strip():
            return None
        return normalize_phone(v)


class PasswordChange(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6, max_length=100)


class AdminUserUpdate(BaseModel):
    role: Optional[str] = Field(default=None, pattern="^(farmer|researcher|admin)$")
    is_active: Optional[bool] = None


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    phone: Optional[str] = None
    role: str
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# ── Crop Schemas ─────────────────────────────────────────────────

class CropCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    category: Optional[str] = None
    unit: str = Field(default="quintal")
    season: Optional[str] = None


class CropUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    category: Optional[str] = None
    unit: Optional[str] = None
    season: Optional[str] = None


class CropResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    category: Optional[str]
    unit: str
    season: Optional[str]


# ── Market Schemas ───────────────────────────────────────────────

class MarketCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    district: Optional[str] = None
    state: str = Field(default="Gujarat")
    location: Optional[str] = None
    market_code: Optional[str] = None


class MarketUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    district: Optional[str] = None
    state: Optional[str] = None
    location: Optional[str] = None
    market_code: Optional[str] = None


class MarketResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    district: Optional[str]
    state: str
    location: Optional[str]
    market_code: Optional[str]


class MarketCropSnapshot(BaseModel):
    crop_id: int
    crop_name: str
    latest_price: float
    latest_date: date


class MarketSummaryResponse(MarketResponse):
    record_count: int = 0
    crop_count: int = 0
    latest_date: Optional[date] = None
    avg_modal_price: Optional[float] = None
    top_crops: List[MarketCropSnapshot] = []


# ── Market Price Schemas ────────────────────────────────────────

class MarketPriceCreate(BaseModel):
    crop_id: int
    market_id: int
    date: date
    min_price: float = Field(..., gt=0)
    max_price: float = Field(..., gt=0)
    modal_price: float = Field(..., gt=0)
    arrival_qty: Optional[float] = Field(default=None, ge=0)
    variety: Optional[str] = None
    source: str = "AGMARKNET"

    @model_validator(mode="after")
    def validate_price_order(self):
        if self.min_price > self.max_price:
            raise ValueError("min_price cannot exceed max_price")
        if self.modal_price < self.min_price or self.modal_price > self.max_price:
            raise ValueError("modal_price must be between min_price and max_price")
        return self


class MarketPriceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    crop_id: int
    market_id: int
    date: date
    min_price: float
    max_price: float
    modal_price: float
    arrival_qty: Optional[float]
    variety: Optional[str]
    source: str
    crop_name: Optional[str] = None
    market_name: Optional[str] = None


class ImportSummary(BaseModel):
    total_records: int
    imported: int
    rejected: int
    errors: List[str] = []


# ── Analytics Schemas ────────────────────────────────────────────

class PriceStats(BaseModel):
    average_price: float
    min_price: float
    max_price: float
    latest_price: float
    price_change_pct: float
    record_count: int
    avg_arrival_qty: Optional[float] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class TrendPoint(BaseModel):
    date: date
    price: float
    min_price: Optional[float] = None
    max_price: Optional[float] = None
    arrival_qty: Optional[float] = None
    crop: Optional[str] = None
    market: Optional[str] = None


class MarketComparisonRow(BaseModel):
    market_id: int
    market: str
    avg_price: float
    min_price: float
    max_price: float
    latest_price: float
    record_count: int


class SeasonalRow(BaseModel):
    month: int
    month_name: str
    avg_price: float
    min_price: Optional[float] = None
    max_price: Optional[float] = None
    record_count: int


# ── Forecast Schemas ────────────────────────────────────────────

class ForecastRequest(BaseModel):
    crop_id: int
    market_id: int
    horizon_days: int = Field(default=30, ge=7, le=90)
    force_retrain: bool = False


class ForecastPoint(BaseModel):
    date: str
    price: float
    ci_lower: Optional[float] = None
    ci_upper: Optional[float] = None


class ForecastResponse(BaseModel):
    id: int
    crop_id: int
    market_id: int
    crop_name: Optional[str] = None
    market_name: Optional[str] = None
    model_name: str
    horizon_days: int
    metrics: Optional[dict]
    forecast: List[ForecastPoint]
    trained_on: Optional[date]
    created_at: Optional[datetime] = None
    disclaimer: str = "Forecast is an estimate based on historical data. Historical trends do not guarantee future prices."


class ForecastHistoryItem(BaseModel):
    id: int
    crop_id: int
    market_id: int
    crop_name: str
    market_name: str
    horizon_days: int
    metrics: Optional[dict]
    trained_on: Optional[date]
    created_at: datetime


# ── Profit Calculator Schemas ────────────────────────────────────

class FarmCostInput(BaseModel):
    seed: float = Field(default=0, ge=0)
    fertilizer: float = Field(default=0, ge=0)
    pesticide: float = Field(default=0, ge=0)
    labour: float = Field(default=0, ge=0)
    irrigation: float = Field(default=0, ge=0)
    machinery: float = Field(default=0, ge=0)
    transportation: float = Field(default=0, ge=0)
    miscellaneous: float = Field(default=0, ge=0)


class ProfitRequest(BaseModel):
    crop_id: int
    market_id: Optional[int] = None
    area: Optional[float] = Field(default=None, gt=0)
    area_unit: str = Field(default="acre")
    expected_production: float = Field(..., gt=0)
    production_unit: str = Field(default="kg", pattern="^(kg|quintal)$")
    costs: FarmCostInput
    selling_price: float = Field(default=0, ge=0)
    price_source: str = Field(default="manual", pattern="^(manual|latest|average|forecast)$")
    horizon_days: int = Field(default=30, ge=7, le=90)


class ProfitResult(BaseModel):
    total_cost: float
    revenue: float
    profit: float
    roi: float
    break_even_price: float
    cost_per_kg: float
    selling_price: float
    expected_production: float
    production_unit: str = "kg"
    price_source: str = "manual"
    crop_name: Optional[str] = None
    market_name: Optional[str] = None
    profit_per_acre: Optional[float] = None
    cost_breakdown: Optional[dict] = None


class SavedFarmPlanCreate(ProfitRequest):
    name: str = Field(..., min_length=1, max_length=120)


class SavedFarmPlanResponse(BaseModel):
    id: int
    name: str
    crop_id: int
    crop_name: str
    market_id: Optional[int] = None
    market_name: Optional[str] = None
    area: Optional[float] = None
    area_unit: str
    expected_production: float
    production_unit: str
    price_source: str
    selling_price: float
    costs: FarmCostInput
    result: ProfitResult
    created_at: datetime


# ── What-If Schemas ──────────────────────────────────────────────

class WhatIfScenario(BaseModel):
    label: str = Field(..., min_length=1, max_length=100)
    selling_price: float = Field(..., gt=0)
    expected_production: Optional[float] = Field(default=None, gt=0)
    fertilizer: Optional[float] = Field(default=None, ge=0)
    labour: Optional[float] = Field(default=None, ge=0)
    transportation: Optional[float] = Field(default=None, ge=0)


class WhatIfRequest(BaseModel):
    base_costs: FarmCostInput
    base_production: float = Field(..., gt=0)
    base_price: float = Field(..., gt=0)
    scenarios: List[WhatIfScenario] = Field(..., min_length=1)


class WhatIfResult(BaseModel):
    label: str
    total_cost: float
    revenue: float
    profit: float
    roi: float


class WhatIfResponse(BaseModel):
    base: WhatIfResult
    scenarios: List[WhatIfResult]


class SavedScenarioCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    config: WhatIfRequest


class SavedScenarioResponse(BaseModel):
    id: int
    name: str
    config: WhatIfRequest
    result: WhatIfResponse
    created_at: datetime


# ── Insight Schemas ─────────────────────────────────────────────

class Insight(BaseModel):
    type: str
    title: str
    message: str
    severity: str = "info"


# ── Dashboard Schemas ────────────────────────────────────────────

class CropSnapshotItem(BaseModel):
    crop_id: int
    crop_name: str
    category: Optional[str] = None
    season: Optional[str] = None
    latest_price: float
    prev_price: float
    change_pct: float
    latest_date: date
    sparkline: List[float] = []


class DashboardOverview(BaseModel):
    total_crops: int
    total_markets: int
    total_price_records: int
    latest_update: Optional[str]
    data_source: str
    crop_snapshots: List[CropSnapshotItem] = []


# ── Translation Schemas ──────────────────────────────────────────

class LanguageInfo(BaseModel):
    code: str
    name: str
    native: str
    rtl: bool = False


class TranslateBatchRequest(BaseModel):
    target_lang: str = Field(..., min_length=2, max_length=12)
    texts: Dict[str, str]


class TranslateBatchResponse(BaseModel):
    target_lang: str
    translations: Dict[str, str]


# ── Generic ──────────────────────────────────────────────────────

class MessageResponse(BaseModel):
    message: str


class ErrorResponse(BaseModel):
    detail: str
