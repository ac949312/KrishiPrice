"""
KrishiPrice — Database Seed Script (MySQL & SQLite compatible)
Creates the initial admin user, crops, markets, and imports the seed price data.
"""

import csv
import os
import sys
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.database import SessionLocal, engine, Base
from app.models import User, Crop, Market, MarketPrice, UserRole
from app.auth import hash_password

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")


def seed_database():
    """Create all tables and seed initial master and historical data."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # 1. Create admin user
        admin = db.query(User).filter(User.email == "admin@krishiprice.in").first()
        if not admin:
            admin = User(
                name="System Admin",
                email="admin@krishiprice.in",
                phone="+919876543210",
                password_hash=hash_password("admin123"),
                role=UserRole.admin,
                is_active=True,
            )
            db.add(admin)
            db.commit()
            print("Admin user created (admin@krishiprice.in / admin123)")
        elif not admin.phone:
            admin.phone = "+919876543210"
            db.commit()

        # 2. Create crops
        crops_path = os.path.join(DATA_DIR, "seed_crops.csv")
        if os.path.exists(crops_path):
            with open(crops_path, encoding="utf-8") as f:
                crop_count = 0
                for row in csv.DictReader(f):
                    if not db.query(Crop).filter(Crop.name == row["name"]).first():
                        db.add(Crop(
                            name=row["name"],
                            category=row["category"],
                            unit=row["unit"],
                            season=row["season"],
                        ))
                        crop_count += 1
                db.commit()
                print(f"{crop_count} crops created")

        # 3. Create markets
        markets_path = os.path.join(DATA_DIR, "seed_markets.csv")
        if os.path.exists(markets_path):
            with open(markets_path, encoding="utf-8") as f:
                market_count = 0
                for row in csv.DictReader(f):
                    if not db.query(Market).filter(Market.name == row["name"]).first():
                        db.add(Market(
                            name=row["name"],
                            district=row["district"],
                            state=row["state"],
                            market_code=row.get("market_code"),
                        ))
                        market_count += 1
                db.commit()
                print(f"{market_count} markets created")

        # 4. Import price data
        prices_path = os.path.join(DATA_DIR, "seed_prices.csv")
        if os.path.exists(prices_path):
            crop_map = {c.name.lower(): c.id for c in db.query(Crop).all()}
            market_map = {m.name.lower(): m.id for m in db.query(Market).all()}

            existing_count = db.query(MarketPrice).count()
            if existing_count > 0:
                print(f"{existing_count:,} price records already exist, skipping import")
            else:
                with open(prices_path, encoding="utf-8") as f:
                    batch = []
                    total = 0
                    for row in csv.DictReader(f):
                        crop_id = crop_map.get(row["crop"].lower())
                        market_id = market_map.get(row["market"].lower())
                        if not crop_id or not market_id:
                            continue

                        try:
                            d = datetime.strptime(row["date"], "%Y-%m-%d").date()
                        except ValueError:
                            continue

                        batch.append(MarketPrice(
                            crop_id=crop_id,
                            market_id=market_id,
                            date=d,
                            min_price=float(row["min_price"]),
                            max_price=float(row["max_price"]),
                            modal_price=float(row["modal_price"]),
                            arrival_qty=float(row["arrival_qty"]) if row.get("arrival_qty") else None,
                            source=(row.get("source") or "Synthetic demonstration data")[:150],
                        ))

                        if len(batch) >= 2500:
                            db.bulk_save_objects(batch)
                            db.commit()
                            total += len(batch)
                            batch = []

                    if batch:
                        db.bulk_save_objects(batch)
                        db.commit()
                        total += len(batch)

                    print(f"{total:,} price records imported")

    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
