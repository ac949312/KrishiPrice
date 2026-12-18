"""
ML Training — train Random Forest Regressor on price data.
"""

import os
import joblib
from sklearn.ensemble import RandomForestRegressor

from app.ml.features import create_features, get_feature_columns
from app.ml.preprocessing import get_clean_series

MODEL_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
os.makedirs(MODEL_DIR, exist_ok=True)


def train_model(db_session, crop_id: int, market_id: int) -> dict:
    """Train a Random Forest model for a specific crop-market pair."""
    df = get_clean_series(db_session, crop_id, market_id)

    if len(df) < 60:
        return {
            "error": f"Insufficient data: only {len(df)} records (minimum 60 daily points required)",
            "record_count": len(df),
        }

    df_features = create_features(df)

    if len(df_features) < 50:
        return {
            "error": f"Insufficient data after feature engineering: only {len(df_features)} records",
            "record_count": len(df_features),
        }

    feature_cols = get_feature_columns()
    X = df_features[feature_cols].values
    y = df_features["modal_price"].values

    split_idx = int(len(X) * 0.8)
    X_train, X_test = X[:split_idx], X[split_idx:]
    y_train, y_test = y[:split_idx], y[split_idx:]

    model = RandomForestRegressor(
        n_estimators=100,
        max_depth=15,
        random_state=42,
        n_jobs=1,
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)
    from app.ml.evaluate import calculate_metrics
    metrics = calculate_metrics(y_test, y_pred)

    model_name = f"rf_crop_{crop_id}_market_{market_id}.joblib"
    model_path = os.path.join(MODEL_DIR, model_name)
    joblib.dump({
        "model": model,
        "feature_cols": feature_cols,
        "crop_id": crop_id,
        "market_id": market_id,
        "last_date": df.index[-1].date(),
        "last_prices": df["modal_price"].tail(30).tolist(),
        "last_dates": [d.date() for d in df.index[-30:]],
        "metrics": metrics,
    }, model_path)

    return {
        "model_path": model_path,
        "metrics": metrics,
        "trained_on": df.index[-1].date(),
        "record_count": len(df_features),
    }
