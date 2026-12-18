"""
Markets Router — CRUD & enriched summary for APMC market master data.
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db
from app.models import User, Market, Crop, MarketPrice
from app.auth import require_admin
from app.schemas import (
    MarketCreate,
    MarketUpdate,
    MarketResponse,
    MarketSummaryResponse,
    MarketCropSnapshot,
)

router = APIRouter()


@router.get("/", response_model=list[MarketResponse])
def list_markets(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return db.query(Market).order_by(Market.name).offset(skip).limit(limit).all()


@router.get("/summary", response_model=list[MarketSummaryResponse])
def markets_summary(db: Session = Depends(get_db)):
    """Return all markets enriched with record counts, latest date, and top crop prices."""
    markets = db.query(Market).order_by(Market.name).all()
    crops_by_id = {c.id: c.name for c in db.query(Crop).all()}

    stats_rows = db.query(
        MarketPrice.market_id,
        func.count(MarketPrice.id),
        func.count(func.distinct(MarketPrice.crop_id)),
        func.max(MarketPrice.date),
        func.avg(MarketPrice.modal_price),
    ).group_by(MarketPrice.market_id).all()

    stats_map = {
        r[0]: {
            "record_count": int(r[1]),
            "crop_count": int(r[2]),
            "latest_date": r[3],
            "avg_modal_price": round(float(r[4]), 2) if r[4] is not None else None,
        }
        for r in stats_rows
    }

    # Fetch latest date per (market_id, crop_id) cleanly
    latest_subq = db.query(
        MarketPrice.market_id,
        MarketPrice.crop_id,
        func.max(MarketPrice.date).label("max_date"),
    ).group_by(MarketPrice.market_id, MarketPrice.crop_id).subquery()

    latest_prices = db.query(MarketPrice).join(
        latest_subq,
        (MarketPrice.market_id == latest_subq.c.market_id)
        & (MarketPrice.crop_id == latest_subq.c.crop_id)
        & (MarketPrice.date == latest_subq.c.max_date),
    ).all()

    market_crops: dict[int, list[MarketCropSnapshot]] = {}
    for p in latest_prices:
        crop_name = crops_by_id.get(p.crop_id)
        if not crop_name:
            continue
        market_crops.setdefault(p.market_id, []).append(
            MarketCropSnapshot(
                crop_id=p.crop_id,
                crop_name=crop_name,
                latest_price=round(float(p.modal_price), 2),
                latest_date=p.date,
            )
        )

    result = []
    for m in markets:
        st = stats_map.get(m.id, {})
        snapshots = sorted(
            market_crops.get(m.id, []),
            key=lambda x: x.latest_price,
            reverse=True,
        )[:4]
        result.append(
            MarketSummaryResponse(
                id=m.id,
                name=m.name,
                district=m.district,
                state=m.state,
                location=m.location,
                market_code=m.market_code,
                record_count=st.get("record_count", 0),
                crop_count=st.get("crop_count", 0),
                latest_date=st.get("latest_date"),
                avg_modal_price=st.get("avg_modal_price"),
                top_crops=snapshots,
            )
        )
    return result


@router.post("/", response_model=MarketResponse, status_code=201)
def create_market(
    payload: MarketCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    name = payload.name.strip()
    if db.query(Market).filter(Market.name.ilike(name)).first():
        raise HTTPException(status_code=400, detail="Market already exists")

    data = payload.model_dump()
    data["name"] = name
    market = Market(**data)
    db.add(market)
    db.commit()
    db.refresh(market)
    return market


@router.put("/{market_id}", response_model=MarketResponse)
def update_market(
    market_id: int,
    payload: MarketUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    market = db.query(Market).filter(Market.id == market_id).first()
    if not market:
        raise HTTPException(status_code=404, detail="Market not found")

    update_data = payload.model_dump(exclude_unset=True)
    if "name" in update_data and update_data["name"]:
        new_name = update_data["name"].strip()
        existing = db.query(Market).filter(Market.name.ilike(new_name), Market.id != market_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Another market with this name already exists")
        update_data["name"] = new_name

    for field, value in update_data.items():
        setattr(market, field, value)

    db.commit()
    db.refresh(market)
    return market


@router.delete("/{market_id}", status_code=204)
def delete_market(
    market_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    market = db.query(Market).filter(Market.id == market_id).first()
    if not market:
        raise HTTPException(status_code=404, detail="Market not found")

    price_count = db.query(MarketPrice).filter(MarketPrice.market_id == market_id).count()
    if price_count > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete '{market.name}' because {price_count:,} price records depend on it.",
        )

    db.delete(market)
    db.commit()
