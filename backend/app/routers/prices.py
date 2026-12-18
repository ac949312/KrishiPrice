"""
Prices Router — list prices, add/delete single price, and bulk CSV import with validation.
"""

import io
import csv
from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db
from app.models import User, Crop, Market, MarketPrice
from app.auth import require_admin
from app.schemas import MarketPriceResponse, MarketPriceCreate, ImportSummary

router = APIRouter()

REQUIRED_COLUMNS = {"date", "crop", "market", "min_price", "max_price", "modal_price"}


@router.get("/", response_model=list[MarketPriceResponse])
def list_prices(
    crop_id: Optional[int] = None,
    market_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
):
    query = db.query(MarketPrice, Crop.name, Market.name).join(
        Crop, MarketPrice.crop_id == Crop.id
    ).join(
        Market, MarketPrice.market_id == Market.id
    )
    if crop_id:
        query = query.filter(MarketPrice.crop_id == crop_id)
    if market_id:
        query = query.filter(MarketPrice.market_id == market_id)
    if start_date:
        query = query.filter(MarketPrice.date >= start_date)
    if end_date:
        query = query.filter(MarketPrice.date <= end_date)

    rows = query.order_by(MarketPrice.date.desc()).offset(skip).limit(limit).all()
    return [
        MarketPriceResponse(
            id=p.id,
            crop_id=p.crop_id,
            market_id=p.market_id,
            date=p.date,
            min_price=p.min_price,
            max_price=p.max_price,
            modal_price=p.modal_price,
            arrival_qty=p.arrival_qty,
            variety=p.variety,
            source=p.source,
            crop_name=c_name,
            market_name=m_name,
        )
        for p, c_name, m_name in rows
    ]


@router.post("/", response_model=MarketPriceResponse, status_code=201)
def create_price(
    payload: MarketPriceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    crop = db.query(Crop).filter(Crop.id == payload.crop_id).first()
    if not crop:
        raise HTTPException(status_code=400, detail="Invalid crop_id")
    market = db.query(Market).filter(Market.id == payload.market_id).first()
    if not market:
        raise HTTPException(status_code=400, detail="Invalid market_id")

    price = MarketPrice(**payload.model_dump())
    db.add(price)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="A price record for this crop, market, date, and variety already exists.",
        )
    db.refresh(price)
    return MarketPriceResponse(
        id=price.id,
        crop_id=price.crop_id,
        market_id=price.market_id,
        date=price.date,
        min_price=price.min_price,
        max_price=price.max_price,
        modal_price=price.modal_price,
        arrival_qty=price.arrival_qty,
        variety=price.variety,
        source=price.source,
        crop_name=crop.name,
        market_name=market.name,
    )


@router.delete("/{price_id}", status_code=204)
def delete_price(
    price_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    price = db.query(MarketPrice).filter(MarketPrice.id == price_id).first()
    if not price:
        raise HTTPException(status_code=404, detail="Price record not found")
    db.delete(price)
    db.commit()


@router.post("/import", response_model=ImportSummary)
async def import_prices_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    filename = file.filename or ""
    if not filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="File must be a .csv file")

    content = await file.read()
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = content.decode("latin-1")
        except UnicodeDecodeError:
            raise HTTPException(status_code=400, detail="File encoding must be UTF-8")

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV file is empty or missing header row")

    headers = {h.lower().strip() for h in reader.fieldnames if h}
    missing = REQUIRED_COLUMNS - headers
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"Missing required columns: {', '.join(sorted(missing))}",
        )

    crop_map = {c.name.lower(): c.id for c in db.query(Crop).all()}
    market_map = {m.name.lower(): m.id for m in db.query(Market).all()}

    seen = set()
    existing = set()
    if crop_map and market_map:
        existing_rows = db.query(
            MarketPrice.crop_id, MarketPrice.market_id,
            MarketPrice.date, MarketPrice.variety,
        ).all()
        for r in existing_rows:
            existing.add((r.crop_id, r.market_id, r.date, r.variety or ""))

    total = 0
    imported = 0
    rejected = 0
    errors = []
    records_to_insert = []

    for row_num, raw_row in enumerate(reader, start=2):
        # Normalize keys so uppercase or padded headers (e.g. " Date ") work properly
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in raw_row.items()}
        if not any(row.values()):
            continue

        total += 1
        row_errors = []

        raw_date = row.get("date", "")
        parsed_date = None
        for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
            try:
                parsed_date = datetime.strptime(raw_date, fmt).date()
                break
            except ValueError:
                continue
        if parsed_date is None:
            row_errors.append(f"Invalid date: '{raw_date}'")

        crop_name = row.get("crop", "").lower()
        market_name = row.get("market", "").lower()
        crop_id = crop_map.get(crop_name)
        market_id = market_map.get(market_name)

        if not crop_id:
            row_errors.append(f"Unknown crop: '{row.get('crop', '')}'")
        if not market_id:
            row_errors.append(f"Unknown market: '{row.get('market', '')}'")

        def parse_price(val: str, field: str) -> Optional[float]:
            if not val:
                row_errors.append(f"Missing {field}")
                return None
            try:
                p = float(val)
                if p <= 0:
                    row_errors.append(f"{field} must be positive: {val}")
                    return None
                return p
            except ValueError:
                row_errors.append(f"Invalid {field}: '{val}'")
                return None

        min_p = parse_price(row.get("min_price", ""), "min_price")
        max_p = parse_price(row.get("max_price", ""), "max_price")
        modal_p = parse_price(row.get("modal_price", ""), "modal_price")

        if min_p and max_p and min_p > max_p:
            row_errors.append(f"min_price ({min_p}) > max_price ({max_p})")
        if min_p and modal_p and modal_p < min_p:
            row_errors.append(f"modal_price ({modal_p}) < min_price ({min_p})")
        if max_p and modal_p and modal_p > max_p:
            row_errors.append(f"modal_price ({modal_p}) > max_price ({max_p})")

        arrival_qty = None
        raw_arrival = row.get("arrival_qty", "")
        if raw_arrival:
            try:
                arrival_qty = float(raw_arrival)
                if arrival_qty < 0:
                    row_errors.append(f"arrival_qty negative: {raw_arrival}")
                    arrival_qty = None
            except ValueError:
                row_errors.append(f"Invalid arrival_qty: '{raw_arrival}'")

        variety = row.get("variety", "") or None
        source = row.get("source", "") or "AGMARKNET"

        if row_errors:
            rejected += 1
            errors.append(f"Row {row_num}: {'; '.join(row_errors)}")
            continue

        dup_key = (crop_id, market_id, parsed_date, variety or "")
        if dup_key in seen:
            rejected += 1
            errors.append(f"Row {row_num}: Duplicate record in file")
            continue
        if dup_key in existing:
            rejected += 1
            errors.append(f"Row {row_num}: Duplicate record (already in database)")
            continue

        seen.add(dup_key)
        records_to_insert.append(MarketPrice(
            crop_id=crop_id,
            market_id=market_id,
            date=parsed_date,
            min_price=min_p,
            max_price=max_p,
            modal_price=modal_p,
            arrival_qty=arrival_qty,
            variety=variety,
            source=source,
        ))

    if records_to_insert:
        db.bulk_save_objects(records_to_insert)
        db.commit()
        imported = len(records_to_insert)

    return ImportSummary(
        total_records=total,
        imported=imported,
        rejected=rejected,
        errors=errors[:50],
    )
