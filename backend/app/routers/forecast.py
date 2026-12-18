"""
Forecast Router — ML-based price forecasting endpoints.
"""

from datetime import date
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Crop, Market, Forecast
from app.schemas import ForecastRequest, ForecastResponse, ForecastPoint, ForecastHistoryItem
from app.ml.predict import predict_forecast

router = APIRouter()


@router.post("/", response_model=ForecastResponse)
def create_forecast(payload: ForecastRequest, db: Session = Depends(get_db)):
    """Generate a price forecast for a crop-market pair."""
    crop = db.query(Crop).filter(Crop.id == payload.crop_id).first()
    if not crop:
        raise HTTPException(status_code=400, detail="Invalid crop_id")

    market = db.query(Market).filter(Market.id == payload.market_id).first()
    if not market:
        raise HTTPException(status_code=400, detail="Invalid market_id")

    result = predict_forecast(
        db,
        payload.crop_id,
        payload.market_id,
        payload.horizon_days,
        force_retrain=payload.force_retrain,
    )

    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])

    forecast_record = Forecast(
        crop_id=payload.crop_id,
        market_id=payload.market_id,
        model_name=result["model_name"],
        horizon_days=payload.horizon_days,
        metrics_json=result["metrics"],
        forecast_json=result["forecast"],
        trained_on=date.fromisoformat(result["trained_on"]) if isinstance(result["trained_on"], str) else result["trained_on"],
    )
    db.add(forecast_record)
    db.commit()
    db.refresh(forecast_record)

    return ForecastResponse(
        id=forecast_record.id,
        crop_id=forecast_record.crop_id,
        market_id=forecast_record.market_id,
        crop_name=crop.name,
        market_name=market.name,
        model_name=forecast_record.model_name,
        horizon_days=forecast_record.horizon_days,
        metrics=forecast_record.metrics_json,
        forecast=[ForecastPoint(**p) for p in forecast_record.forecast_json],
        trained_on=forecast_record.trained_on,
        created_at=forecast_record.created_at,
        disclaimer=result["disclaimer"],
    )


@router.get("/models")
def list_models():
    """List available forecasting models."""
    return {
        "models": [
            {
                "name": "random_forest",
                "description": "Random Forest Regressor (100 trees) with cyclical calendar, lag, and rolling window features plus 15th–85th percentile uncertainty bands.",
                "metrics": ["MAE", "RMSE", "MAPE", "R²"],
            }
        ],
    }


@router.get("/history", response_model=List[ForecastHistoryItem])
def list_forecast_history(limit: int = 10, db: Session = Depends(get_db)):
    """Retrieve most recent generated forecasts."""
    rows = db.query(Forecast).order_by(Forecast.created_at.desc()).limit(limit).all()
    crops = {c.id: c.name for c in db.query(Crop).all()}
    markets = {m.id: m.name for m in db.query(Market).all()}
    return [
        ForecastHistoryItem(
            id=r.id,
            crop_id=r.crop_id,
            market_id=r.market_id,
            crop_name=crops.get(r.crop_id, "Unknown"),
            market_name=markets.get(r.market_id, "Unknown"),
            horizon_days=r.horizon_days,
            metrics=r.metrics_json,
            trained_on=r.trained_on,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.get("/{forecast_id}", response_model=ForecastResponse)
def get_forecast(forecast_id: int, db: Session = Depends(get_db)):
    """Retrieve a cached forecast by ID."""
    forecast = db.query(Forecast).filter(Forecast.id == forecast_id).first()
    if not forecast:
        raise HTTPException(status_code=404, detail="Forecast not found")

    crop = db.query(Crop).filter(Crop.id == forecast.crop_id).first()
    market = db.query(Market).filter(Market.id == forecast.market_id).first()

    return ForecastResponse(
        id=forecast.id,
        crop_id=forecast.crop_id,
        market_id=forecast.market_id,
        crop_name=crop.name if crop else None,
        market_name=market.name if market else None,
        model_name=forecast.model_name,
        horizon_days=forecast.horizon_days,
        metrics=forecast.metrics_json,
        forecast=[ForecastPoint(**p) for p in forecast.forecast_json],
        trained_on=forecast.trained_on,
        created_at=forecast.created_at,
    )
