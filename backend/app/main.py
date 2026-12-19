"""
KrishiPrice — FastAPI Application Entry Point (MySQL + Render ready)
"""

from contextlib import asynccontextmanager
import threading

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.config import get_settings
from app.database import Base, engine, SessionLocal
from app.models import Crop, MarketPrice, User

settings = get_settings()


def _ensure_schema_migrations():
    """Idempotently add any new columns on existing tables (MySQL & SQLite)."""
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())

    with engine.begin() as conn:
        if "users" in existing_tables:
            user_cols = {c["name"] for c in inspector.get_columns("users")}
            if "phone" not in user_cols:
                try:
                    conn.execute(text("ALTER TABLE users ADD COLUMN phone VARCHAR(24) NULL"))
                    conn.execute(text("CREATE UNIQUE INDEX ix_users_phone ON users (phone)"))
                except Exception:
                    pass

        if "market_prices" in existing_tables:
            mp_indexes = {idx["name"] for idx in inspector.get_indexes("market_prices")}
            if "ix_mp_crop_market_date" not in mp_indexes:
                try:
                    conn.execute(text("CREATE INDEX ix_mp_crop_market_date ON market_prices (crop_id, market_id, date)"))
                except Exception:
                    pass
            if "ix_mp_crop_date" not in mp_indexes:
                try:
                    conn.execute(text("CREATE INDEX ix_mp_crop_date ON market_prices (crop_id, date)"))
                except Exception:
                    pass

        if "farms" in existing_tables:
            farm_cols = {c["name"] for c in inspector.get_columns("farms")}
            migrations = [
                ("name", "VARCHAR(120)"),
                ("market_id", "INTEGER"),
                ("selling_price", "FLOAT"),
                ("price_source", "VARCHAR(30)"),
            ]
            for col_name, col_type in migrations:
                if col_name not in farm_cols:
                    try:
                        conn.execute(text(f"ALTER TABLE farms ADD COLUMN {col_name} {col_type}"))
                    except Exception:
                        pass


def _background_seed_prices():
    """Populate 113k historical prices asynchronously after /health binds cleanly."""
    try:
        from seed_db import seed_price_history
        seed_price_history()
    except Exception as exc:
        print(f"Background price seed warning: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_schema_migrations()

    # Auto-seed fresh cloud/Render MySQL databases cleanly without blocking port bind
    if settings.AUTO_SEED:
        db = SessionLocal()
        try:
            has_crops = db.query(Crop).count() > 0
            has_users = db.query(User).count() > 0
            price_count = db.query(MarketPrice).count()
        finally:
            db.close()

        if not has_crops or not has_users:
            from seed_db import seed_master_data
            seed_master_data()

        if price_count < 110000:
            threading.Thread(target=_background_seed_prices, daemon=True).start()

    yield


app = FastAPI(
    title=f"{settings.APP_NAME} API",
    description=(
        "APMC Price Trend & Agricultural Profit Decision Support System. "
        "Powered by Python FastAPI, MySQL, and Random Forest ML."
    ),
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from app.routers import (  # noqa: E402
    auth, crops, markets, prices, analytics, profit, whatif, forecast, exports, translate,
)

app.include_router(auth.router, prefix=f"{settings.API_PREFIX}/auth", tags=["Auth"])
app.include_router(crops.router, prefix=f"{settings.API_PREFIX}/crops", tags=["Crops"])
app.include_router(markets.router, prefix=f"{settings.API_PREFIX}/markets", tags=["Markets"])
app.include_router(prices.router, prefix=f"{settings.API_PREFIX}/prices", tags=["Prices"])
app.include_router(analytics.router, prefix=f"{settings.API_PREFIX}/analytics", tags=["Analytics"])
app.include_router(profit.router, prefix=f"{settings.API_PREFIX}/profit", tags=["Profit"])
app.include_router(whatif.router, prefix=f"{settings.API_PREFIX}/what-if", tags=["What-If"])
app.include_router(forecast.router, prefix=f"{settings.API_PREFIX}/forecast", tags=["Forecast"])
app.include_router(exports.router, prefix=f"{settings.API_PREFIX}/export", tags=["Export"])
app.include_router(translate.router, prefix=f"{settings.API_PREFIX}/translate", tags=["Translation"])


@app.get("/health", tags=["System"])
@app.get(f"{settings.API_PREFIX}/health", tags=["System"])
def health_check():
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "database": "mysql" if not str(engine.url).startswith("sqlite") else "sqlite",
        "data_source": settings.DATA_SOURCE,
        "data_last_updated": settings.DATA_LAST_UPDATED,
        "disclaimer": "Historical data, not live. Forecasts are estimates, not guaranteed prices.",
    }


@app.get("/", tags=["System"])
def root():
    return {
        "name": settings.APP_NAME,
        "description": "APMC Price Trend & Agricultural Profit Decision Support System",
        "docs": "/docs",
        "health": "/health",
    }
