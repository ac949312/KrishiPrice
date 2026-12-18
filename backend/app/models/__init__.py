"""
SQLAlchemy ORM models — all 8 tables for KrishiPrice (MySQL utf8mb4 + SQLite compatible).
"""

import enum
from datetime import datetime, timezone

from sqlalchemy import (
    Column, String, Integer, Float, Date, DateTime, Boolean,
    ForeignKey, Enum as SAEnum, UniqueConstraint, Index, JSON,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utc_now_naive() -> datetime:
    """Return current UTC time as a naive datetime."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


# ── Enums ────────────────────────────────────────────────────────

class UserRole(str, enum.Enum):
    farmer = "farmer"
    researcher = "researcher"
    admin = "admin"


# ── 1. Users ─────────────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    phone = Column(String(24), unique=True, index=True, nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(SAEnum(UserRole), default=UserRole.farmer, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=utc_now_naive, nullable=False)

    farms = relationship("Farm", back_populates="user", cascade="all, delete-orphan")
    scenarios = relationship("Scenario", back_populates="user", cascade="all, delete-orphan")


# ── 2. Crops ──────────────────────────────────────────────────────

class Crop(Base):
    __tablename__ = "crops"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(100), unique=True, nullable=False, index=True)
    category = Column(String(50), nullable=True)
    unit = Column(String(20), default="quintal")
    season = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=utc_now_naive, nullable=False)

    prices = relationship("MarketPrice", back_populates="crop")
    farms = relationship("Farm", back_populates="crop")


# ── 3. Markets ────────────────────────────────────────────────────

class Market(Base):
    __tablename__ = "markets"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(150), unique=True, nullable=False, index=True)
    district = Column(String(100), nullable=True)
    state = Column(String(100), default="Gujarat")
    location = Column(String(255), nullable=True)
    market_code = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=utc_now_naive, nullable=False)

    prices = relationship("MarketPrice", back_populates="market")


# ── 4. Market Prices ─────────────────────────────────────────────

class MarketPrice(Base):
    __tablename__ = "market_prices"
    __table_args__ = (
        UniqueConstraint(
            "crop_id", "market_id", "date", "variety",
            name="uq_price_crop_market_date_variety"
        ),
        Index("ix_mp_crop_market_date", "crop_id", "market_id", "date"),
        Index("ix_mp_crop_date", "crop_id", "date"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    crop_id = Column(ForeignKey("crops.id"), nullable=False, index=True)
    market_id = Column(ForeignKey("markets.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    min_price = Column(Float, nullable=False)
    max_price = Column(Float, nullable=False)
    modal_price = Column(Float, nullable=False)
    arrival_qty = Column(Float, nullable=True)
    variety = Column(String(100), nullable=True)
    source = Column(String(150), default="AGMARKNET")

    crop = relationship("Crop", back_populates="prices")
    market = relationship("Market", back_populates="prices")


# ── 5. Farms ─────────────────────────────────────────────────────

class Farm(Base):
    __tablename__ = "farms"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(ForeignKey("users.id"), nullable=True, index=True)
    crop_id = Column(ForeignKey("crops.id"), nullable=False)
    area = Column(Float, nullable=True)
    area_unit = Column(String(20), default="acre")
    expected_production = Column(Float, nullable=False)
    production_unit = Column(String(20), default="kg")
    created_at = Column(DateTime, default=utc_now_naive, nullable=False)

    name = Column(String(120), nullable=True)
    market_id = Column(Integer, nullable=True)
    selling_price = Column(Float, nullable=True)
    price_source = Column(String(30), nullable=True)

    user = relationship("User", back_populates="farms")
    crop = relationship("Crop", back_populates="farms")
    cost = relationship("FarmCost", back_populates="farm", uselist=False, cascade="all, delete-orphan")


# ── 6. Farm Costs ────────────────────────────────────────────────

class FarmCost(Base):
    __tablename__ = "farm_costs"

    farm_id = Column(ForeignKey("farms.id"), primary_key=True)
    seed = Column(Float, default=0)
    fertilizer = Column(Float, default=0)
    pesticide = Column(Float, default=0)
    labour = Column(Float, default=0)
    irrigation = Column(Float, default=0)
    machinery = Column(Float, default=0)
    transportation = Column(Float, default=0)
    miscellaneous = Column(Float, default=0)

    farm = relationship("Farm", back_populates="cost")

    @property
    def total_cost(self) -> float:
        return (
            (self.seed or 0) + (self.fertilizer or 0) + (self.pesticide or 0)
            + (self.labour or 0) + (self.irrigation or 0) + (self.machinery or 0)
            + (self.transportation or 0) + (self.miscellaneous or 0)
        )


# ── 7. Forecasts ─────────────────────────────────────────────────

class Forecast(Base):
    __tablename__ = "forecasts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    crop_id = Column(ForeignKey("crops.id"), nullable=False, index=True)
    market_id = Column(ForeignKey("markets.id"), nullable=False, index=True)
    model_name = Column(String(50), default="random_forest")
    horizon_days = Column(Integer, default=30)
    metrics_json = Column(JSON, nullable=True)
    forecast_json = Column(JSON, nullable=True)
    trained_on = Column(Date, nullable=True)
    created_at = Column(DateTime, default=utc_now_naive, nullable=False)


# ── 8. Scenarios ────────────────────────────────────────────────

class Scenario(Base):
    __tablename__ = "scenarios"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(ForeignKey("users.id"), nullable=True, index=True)
    name = Column(String(100), nullable=True)
    config_json = Column(JSON, nullable=True)
    result_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=utc_now_naive, nullable=False)

    user = relationship("User", back_populates="scenarios")
