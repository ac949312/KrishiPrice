"""
ML Preprocessing — data cleaning and preparation for time-series forecasting.
"""

import pandas as pd


def load_price_series(db_session, crop_id: int, market_id: int) -> pd.DataFrame:
    """Load market prices from DB and return a clean DataFrame."""
    from app.models import MarketPrice

    query = db_session.query(MarketPrice).filter(
        MarketPrice.crop_id == crop_id,
        MarketPrice.market_id == market_id,
    ).order_by(MarketPrice.date)

    records = [
        {
            "date": p.date,
            "modal_price": p.modal_price,
            "min_price": p.min_price,
            "max_price": p.max_price,
        }
        for p in query.all()
    ]

    if not records:
        return pd.DataFrame()

    df = pd.DataFrame(records)
    df["date"] = pd.to_datetime(df["date"])
    df = df.set_index("date").sort_index()
    return df


def clean_price_series(df: pd.DataFrame) -> pd.DataFrame:
    """Clean a price series: handle missing values, detect outliers."""
    if df.empty:
        return df

    df = df.resample("D").mean()
    df["modal_price"] = df["modal_price"].interpolate(method="linear")
    df["min_price"] = df["min_price"].interpolate(method="linear")
    df["max_price"] = df["max_price"].interpolate(method="linear")
    df = df.dropna(subset=["modal_price"])

    Q1 = df["modal_price"].quantile(0.25)
    Q3 = df["modal_price"].quantile(0.75)
    IQR = Q3 - Q1
    if IQR > 0:
        lower_bound = Q1 - 1.5 * IQR
        upper_bound = Q3 + 1.5 * IQR
        df["modal_price"] = df["modal_price"].clip(lower=lower_bound, upper=upper_bound)

    return df


def get_clean_series(db_session, crop_id: int, market_id: int) -> pd.DataFrame:
    """Load and clean in one step."""
    df = load_price_series(db_session, crop_id, market_id)
    return clean_price_series(df)
