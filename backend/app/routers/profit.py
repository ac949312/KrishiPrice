"""
Profit Router — farm cost, revenue, profit, ROI, break-even, and saved farm plans.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db
from app.models import Crop, Market, MarketPrice, Farm, FarmCost, User
from app.auth import get_current_user
from app.schemas import (
    ProfitRequest,
    ProfitResult,
    FarmCostInput,
    SavedFarmPlanCreate,
    SavedFarmPlanResponse,
)
from app.ml.predict import predict_forecast

router = APIRouter()


def _compute_profit(payload: ProfitRequest, db: Session) -> ProfitResult:
    crop = db.query(Crop).filter(Crop.id == payload.crop_id).first()
    if not crop:
        raise HTTPException(status_code=400, detail="Invalid crop_id")

    market_name: Optional[str] = None
    if payload.market_id:
        market = db.query(Market).filter(Market.id == payload.market_id).first()
        if not market:
            raise HTTPException(status_code=400, detail="Invalid market_id")
        market_name = market.name

    selling_price = payload.selling_price

    if payload.price_source == "latest":
        q = db.query(MarketPrice).filter(MarketPrice.crop_id == payload.crop_id)
        if payload.market_id:
            q = q.filter(MarketPrice.market_id == payload.market_id)
        latest = q.order_by(MarketPrice.date.desc()).first()
        if not latest:
            raise HTTPException(status_code=400, detail="No market price data available for this selection")
        selling_price = (latest.modal_price / 100) if payload.production_unit == "kg" else latest.modal_price

    elif payload.price_source == "average":
        q = db.query(func.avg(MarketPrice.modal_price)).filter(MarketPrice.crop_id == payload.crop_id)
        if payload.market_id:
            q = q.filter(MarketPrice.market_id == payload.market_id)
        avg = q.scalar()
        if not avg:
            raise HTTPException(status_code=400, detail="No historical price data available for this selection")
        selling_price = (float(avg) / 100) if payload.production_unit == "kg" else float(avg)

    elif payload.price_source == "forecast":
        target_market_id = payload.market_id
        if not target_market_id:
            first_market = db.query(MarketPrice.market_id).filter(
                MarketPrice.crop_id == payload.crop_id
            ).first()
            if not first_market:
                raise HTTPException(status_code=400, detail="No market price data available to generate forecast")
            target_market_id = first_market[0]
            m = db.query(Market).filter(Market.id == target_market_id).first()
            market_name = m.name if m else None

        fc = predict_forecast(db, payload.crop_id, target_market_id, payload.horizon_days)
        if "error" in fc:
            raise HTTPException(status_code=400, detail=fc["error"])
        fc_prices = [p["price"] for p in fc["forecast"]]
        avg_fc_qtl = sum(fc_prices) / len(fc_prices)
        selling_price = (avg_fc_qtl / 100) if payload.production_unit == "kg" else avg_fc_qtl

    else:
        if selling_price <= 0:
            raise HTTPException(status_code=400, detail="Selling price must be greater than 0 for manual entry")

    costs = payload.costs
    cost_breakdown = {
        "seed": round(costs.seed, 2),
        "fertilizer": round(costs.fertilizer, 2),
        "pesticide": round(costs.pesticide, 2),
        "labour": round(costs.labour, 2),
        "irrigation": round(costs.irrigation, 2),
        "machinery": round(costs.machinery, 2),
        "transportation": round(costs.transportation, 2),
        "miscellaneous": round(costs.miscellaneous, 2),
    }
    selling_price = round(float(selling_price), 2)
    total_cost = sum(cost_breakdown.values())
    revenue = selling_price * payload.expected_production
    profit = revenue - total_cost
    roi = (profit / total_cost * 100) if total_cost > 0 else 0.0
    break_even_price = total_cost / payload.expected_production
    cost_per_kg = total_cost / (
        payload.expected_production * 100 if payload.production_unit == "quintal" else payload.expected_production
    )
    profit_per_acre = (profit / payload.area) if payload.area and payload.area > 0 else None

    return ProfitResult(
        total_cost=round(total_cost, 2),
        revenue=round(revenue, 2),
        profit=round(profit, 2),
        roi=round(roi, 2),
        break_even_price=round(break_even_price, 2),
        cost_per_kg=round(cost_per_kg, 2),
        selling_price=round(selling_price, 2),
        expected_production=payload.expected_production,
        production_unit=payload.production_unit,
        price_source=payload.price_source,
        crop_name=crop.name,
        market_name=market_name or "All Markets",
        profit_per_acre=round(profit_per_acre, 2) if profit_per_acre is not None else None,
        cost_breakdown=cost_breakdown,
    )


@router.post("/calculate", response_model=ProfitResult)
def calculate_profit(payload: ProfitRequest, db: Session = Depends(get_db)):
    return _compute_profit(payload, db)


@router.get("/plans", response_model=List[SavedFarmPlanResponse])
def list_saved_plans(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    farms = db.query(Farm).filter(Farm.user_id == current_user.id).order_by(Farm.created_at.desc()).all()
    crops_map = {c.id: c.name for c in db.query(Crop).all()}
    markets_map = {m.id: m.name for m in db.query(Market).all()}

    plans = []
    for farm in farms:
        fc = farm.cost
        cost_input = FarmCostInput(
            seed=fc.seed if fc else 0,
            fertilizer=fc.fertilizer if fc else 0,
            pesticide=fc.pesticide if fc else 0,
            labour=fc.labour if fc else 0,
            irrigation=fc.irrigation if fc else 0,
            machinery=fc.machinery if fc else 0,
            transportation=fc.transportation if fc else 0,
            miscellaneous=fc.miscellaneous if fc else 0,
        )
        sp = farm.selling_price or 0.0
        ps = farm.price_source or "manual"
        total_cost = fc.total_cost if fc else 0.0
        revenue = sp * farm.expected_production
        profit = revenue - total_cost
        roi = (profit / total_cost * 100) if total_cost > 0 else 0.0
        break_even = total_cost / farm.expected_production if farm.expected_production > 0 else 0.0
        cost_per_kg = total_cost / (
            farm.expected_production * 100 if farm.production_unit == "quintal" else farm.expected_production
        )

        plans.append(
            SavedFarmPlanResponse(
                id=farm.id,
                name=farm.name or f"{crops_map.get(farm.crop_id, 'Crop')} Plan #{farm.id}",
                crop_id=farm.crop_id,
                crop_name=crops_map.get(farm.crop_id, "Unknown"),
                market_id=farm.market_id,
                market_name=markets_map.get(farm.market_id) if farm.market_id else "All Markets",
                area=farm.area,
                area_unit=farm.area_unit,
                expected_production=farm.expected_production,
                production_unit=farm.production_unit,
                price_source=ps,
                selling_price=round(sp, 2),
                costs=cost_input,
                result=ProfitResult(
                    total_cost=round(total_cost, 2),
                    revenue=round(revenue, 2),
                    profit=round(profit, 2),
                    roi=round(roi, 2),
                    break_even_price=round(break_even, 2),
                    cost_per_kg=round(cost_per_kg, 2),
                    selling_price=round(sp, 2),
                    expected_production=farm.expected_production,
                    production_unit=farm.production_unit,
                    price_source=ps,
                    crop_name=crops_map.get(farm.crop_id, "Unknown"),
                    market_name=markets_map.get(farm.market_id) if farm.market_id else "All Markets",
                    profit_per_acre=round(profit / farm.area, 2) if farm.area and farm.area > 0 else None,
                ),
                created_at=farm.created_at,
            )
        )
    return plans


@router.post("/plans", response_model=SavedFarmPlanResponse, status_code=201)
def save_farm_plan(
    payload: SavedFarmPlanCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    computed = _compute_profit(payload, db)

    farm = Farm(
        user_id=current_user.id,
        crop_id=payload.crop_id,
        market_id=payload.market_id,
        name=payload.name.strip(),
        area=payload.area,
        area_unit=payload.area_unit,
        expected_production=payload.expected_production,
        production_unit=payload.production_unit,
        selling_price=computed.selling_price,
        price_source=payload.price_source,
    )
    db.add(farm)
    db.flush()

    farm_cost = FarmCost(
        farm_id=farm.id,
        seed=payload.costs.seed,
        fertilizer=payload.costs.fertilizer,
        pesticide=payload.costs.pesticide,
        labour=payload.costs.labour,
        irrigation=payload.costs.irrigation,
        machinery=payload.costs.machinery,
        transportation=payload.costs.transportation,
        miscellaneous=payload.costs.miscellaneous,
    )
    db.add(farm_cost)
    db.commit()
    db.refresh(farm)

    return SavedFarmPlanResponse(
        id=farm.id,
        name=farm.name,
        crop_id=farm.crop_id,
        crop_name=computed.crop_name or "Crop",
        market_id=farm.market_id,
        market_name=computed.market_name,
        area=farm.area,
        area_unit=farm.area_unit,
        expected_production=farm.expected_production,
        production_unit=farm.production_unit,
        price_source=farm.price_source,
        selling_price=computed.selling_price,
        costs=payload.costs,
        result=computed,
        created_at=farm.created_at,
    )


@router.delete("/plans/{plan_id}", status_code=204)
def delete_farm_plan(
    plan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    farm = db.query(Farm).filter(Farm.id == plan_id, Farm.user_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Saved farm plan not found")
    db.delete(farm)
    db.commit()
