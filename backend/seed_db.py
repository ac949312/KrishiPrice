"""
KrishiPrice — Database Seed Script (MySQL, TiDB Cloud & SQLite compatible)
Creates the initial admin user, crops, markets, and imports historical price data idempotently.
"""

import csv
import os
import sys
from datetime import datetime

from sqlalchemy.exc import IntegrityError

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.auth import hash_password
from app.database import Base, SessionLocal, engine, is_sqlite
from app.models import Crop, Market, MarketPrice, User, UserRole

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
PRICE_BATCH_SIZE = 500  # Small chunk size avoids TiDB Serverless packet/txn limits and timeouts


def seed_master_data() -> None:
    """Create tables and idempotently seed admin user, 7 crops, and 5 APMC markets (<1s)."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        admin = db.query(User).filter(User.email == "admin@krishiprice.in").first()
        if not admin:
            try:
                db.add(User(
                    name="System Admin",
                    email="admin@krishiprice.in",
                    phone="+919876543210",
                    password_hash=hash_password("admin123"),
                    role=UserRole.admin,
                    is_active=True,
                ))
                db.commit()
                print("Admin user created (admin@krishiprice.in / admin123)")
            except IntegrityError:
                db.rollback()
        elif not admin.phone:
            admin.phone = "+919876543210"
            db.commit()

        crops_path = os.path.join(DATA_DIR, "seed_crops.csv")
        if os.path.exists(crops_path):
            crop_count = 0
            with open(crops_path, encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    if not db.query(Crop).filter(Crop.name == row["name"]).first():
                        try:
                            db.add(Crop(
                                name=row["name"],
                                category=row["category"],
                                unit=row["unit"],
                                season=row["season"],
                            ))
                            db.commit()
                            crop_count += 1
                        except IntegrityError:
                            db.rollback()
            print(f"{crop_count} crops created")

        markets_path = os.path.join(DATA_DIR, "seed_markets.csv")
        if os.path.exists(markets_path):
            market_count = 0
            with open(markets_path, encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    if not db.query(Market).filter(Market.name == row["name"]).first():
                        try:
                            db.add(Market(
                                name=row["name"],
                                district=row["district"],
                                state=row["state"],
                                market_code=row.get("market_code"),
                            ))
                            db.commit()
                            market_count += 1
                        except IntegrityError:
                            db.rollback()
            print(f"{market_count} markets created")
    finally:
        db.close()


def _insert_price_batch(batch: list[dict]) -> None:
    """Insert a chunk of price dicts cleanly using multi-row Core INSERT IGNORE on MySQL/TiDB."""
    if not batch:
        return
    stmt = MarketPrice.__table__.insert()
    if not is_sqlite:
        stmt = stmt.prefix_with("IGNORE")
    else:
        stmt = stmt.prefix_with("OR IGNORE")

    with engine.begin() as conn:
        conn.execute(stmt, batch)


def seed_price_history() -> None:
    """Idempotently bulk-import historical APMC prices in small cloud-safe Core batches."""
    prices_path = os.path.join(DATA_DIR, "seed_prices.csv")
    if not os.path.exists(prices_path):
        return

    db = SessionLocal()
    try:
        existing_count = db.query(MarketPrice).count()
        if existing_count >= 110000:
            print(f"{existing_count:,} price records already exist, skipping import")
            return

        existing_keys: set = set()
        if existing_count > 0:
            existing_keys = set(
                db.query(MarketPrice.crop_id, MarketPrice.market_id, MarketPrice.date).all()
            )

        crop_map = {c.name.lower(): c.id for c in db.query(Crop).all()}
        market_map = {m.name.lower(): m.id for m in db.query(Market).all()}
    finally:
        db.close()

    if not crop_map or not market_map:
        return

    batch: list[dict] = []
    total = 0
    with open(prices_path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            crop_id = crop_map.get(row["crop"].lower())
            market_id = market_map.get(row["market"].lower())
            if not crop_id or not market_id:
                continue

            try:
                d = datetime.strptime(row["date"], "%Y-%m-%d").date()
            except ValueError:
                continue

            if existing_keys and (crop_id, market_id, d) in existing_keys:
                continue

            batch.append({
                "crop_id": crop_id,
                "market_id": market_id,
                "date": d,
                "min_price": float(row["min_price"]),
                "max_price": float(row["max_price"]),
                "modal_price": float(row["modal_price"]),
                "arrival_qty": float(row["arrival_qty"]) if row.get("arrival_qty") else None,
                "variety": None,
                "source": (row.get("source") or "Synthetic demonstration data")[:150],
            })

            if len(batch) >= PRICE_BATCH_SIZE:
                _insert_price_batch(batch)
                total += len(batch)
                batch = []

    if batch:
        _insert_price_batch(batch)
        total += len(batch)

    print(f"{total:,} price records processed/imported")


def seed_database() -> None:
    """Create all tables and seed initial master and historical data."""
    seed_master_data()
    seed_price_history()


if __name__ == "__main__":
    seed_database()
