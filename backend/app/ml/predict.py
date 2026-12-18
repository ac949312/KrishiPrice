"""
ML Prediction — generate future price forecasts with confidence intervals.
"""

import os
import joblib
import pandas as pd
import numpy as np
from datetime import timedelta
from sqlalchemy import func

from app.ml.train import MODEL_DIR, train_model


def load_model(crop_id: int, market_id: int) -> dict | None:
    model_name = f"rf_crop_{crop_id}_market_{market_id}.joblib"
    model_path = os.path.join(MODEL_DIR, model_name)
    if not os.path.exists(model_path):
        return None
    return joblib.load(model_path)


def get_or_train_model(
    db_session,
    crop_id: int,
    market_id: int,
    force_retrain: bool = False,
) -> dict:
    """Load a cached model or train/retrain if missing or stale."""
    from app.models import MarketPrice

    artifact = None if force_retrain else load_model(crop_id, market_id)

    # Auto-retrain if newer price records were imported into DB since training
    if artifact is not None:
        latest_db_date = db_session.query(func.max(MarketPrice.date)).filter(
            MarketPrice.crop_id == crop_id,
            MarketPrice.market_id == market_id,
        ).scalar()
        if latest_db_date and artifact.get("last_date") and latest_db_date > artifact["last_date"]:
            artifact = None

    if artifact is None:
        result = train_model(db_session, crop_id, market_id)
        if "error" in result:
            return result
        artifact = load_model(crop_id, market_id)
    return artifact


def predict_forecast(
    db_session,
    crop_id: int,
    market_id: int,
    horizon_days: int = 30,
    force_retrain: bool = False,
) -> dict:
    """Generate a price forecast with tree-ensemble confidence bands."""
    artifact = get_or_train_model(db_session, crop_id, market_id, force_retrain=force_retrain)
    if not artifact or "error" in artifact:
        return artifact or {"error": "Unable to load or train forecast model"}

    model = artifact["model"]
    feature_cols = artifact["feature_cols"]
    last_date = artifact["last_date"]
    metrics = artifact["metrics"]
    last_prices = artifact["last_prices"]

    future_dates = pd.date_range(
        start=last_date + timedelta(days=1),
        periods=horizon_days,
        freq="D",
    )

    predictions = []
    price_history = list(last_prices)

    for future_date in future_dates:
        week_of_year = int(future_date.isocalendar()[1])
        features = {
            "year": future_date.year,
            "month": future_date.month,
            "day": future_date.day,
            "dayofweek": future_date.dayofweek,
            "weekofyear": week_of_year,
            "month_sin": np.sin(2 * np.pi * future_date.month / 12),
            "month_cos": np.cos(2 * np.pi * future_date.month / 12),
            "week_sin": np.sin(2 * np.pi * week_of_year / 52),
            "week_cos": np.cos(2 * np.pi * week_of_year / 52),
            "price_lag_1": price_history[-1],
            "price_lag_7": price_history[-7] if len(price_history) >= 7 else price_history[0],
            "price_lag_30": price_history[-30] if len(price_history) >= 30 else price_history[0],
        }

        recent_7 = price_history[-7:]
        recent_30 = price_history[-30:]
        features["rolling_mean_7"] = float(np.mean(recent_7))
        features["rolling_mean_30"] = float(np.mean(recent_30))
        features["rolling_std_7"] = float(np.std(recent_7)) if len(recent_7) > 1 else 0.0

        X = np.array([[features[col] for col in feature_cols]])

        if hasattr(model, "estimators_") and model.estimators_:
            tree_preds = np.array([tree.predict(X)[0] for tree in model.estimators_])
            pred = float(np.mean(tree_preds))
            ci_lower = float(np.percentile(tree_preds, 15))
            ci_upper = float(np.percentile(tree_preds, 85))
        else:
            pred = float(model.predict(X)[0])
            ci_lower = pred * 0.96
            ci_upper = pred * 1.04

        predictions.append({
            "date": future_date.date().isoformat(),
            "price": round(pred, 2),
            "ci_lower": round(ci_lower, 2),
            "ci_upper": round(ci_upper, 2),
        })

        price_history.append(pred)

    return {
        "forecast": predictions,
        "metrics": metrics,
        "model_name": "random_forest",
        "trained_on": last_date.isoformat() if hasattr(last_date, "isoformat") else str(last_date),
        "horizon_days": horizon_days,
        "disclaimer": "Forecast is an estimate based on historical data. Historical trends do not guarantee future prices.",
    }
