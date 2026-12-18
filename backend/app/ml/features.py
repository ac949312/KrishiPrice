"""
ML Feature Engineering — create time-series features for price forecasting.
"""

import numpy as np
import pandas as pd


def create_features(df: pd.DataFrame) -> pd.DataFrame:
    """Create features from a price series DataFrame."""
    df = df.copy()

    df["year"] = df.index.year
    df["month"] = df.index.month
    df["day"] = df.index.day
    df["dayofweek"] = df.index.dayofweek
    df["weekofyear"] = df.index.isocalendar().week.astype(int)

    df["month_sin"] = np.sin(2 * np.pi * df["month"] / 12)
    df["month_cos"] = np.cos(2 * np.pi * df["month"] / 12)
    df["week_sin"] = np.sin(2 * np.pi * df["weekofyear"] / 52)
    df["week_cos"] = np.cos(2 * np.pi * df["weekofyear"] / 52)

    df["price_lag_1"] = df["modal_price"].shift(1)
    df["price_lag_7"] = df["modal_price"].shift(7)
    df["price_lag_30"] = df["modal_price"].shift(30)

    df["rolling_mean_7"] = df["modal_price"].rolling(window=7).mean()
    df["rolling_mean_30"] = df["modal_price"].rolling(window=30).mean()
    df["rolling_std_7"] = df["modal_price"].rolling(window=7).std()

    df = df.dropna()
    return df


def get_feature_columns() -> list:
    """Return the list of feature column names used for training."""
    return [
        "year", "month", "day", "dayofweek", "weekofyear",
        "month_sin", "month_cos", "week_sin", "week_cos",
        "price_lag_1", "price_lag_7", "price_lag_30",
        "rolling_mean_7", "rolling_mean_30", "rolling_std_7",
    ]
