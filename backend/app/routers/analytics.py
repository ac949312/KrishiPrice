"""
Analytics Router — price statistics, trends, market comparison, seasonal analysis, insights, dashboard.
"""

from datetime import date, timedelta
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db
from app.models import Crop, Market, MarketPrice
from app.schemas import (
    PriceStats,
    TrendPoint,
    MarketComparisonRow,
    SeasonalRow,
    DashboardOverview,
    CropSnapshotItem,
    Insight,
)

router = APIRouter()

RANGE_MAP = {
    "7d": 7,
    "30d": 30,
    "3m": 90,
    "6m": 180,
    "1y": 365,
    "2y": 730,
    "5y": 1825,
    "all": 36500,
}

MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


def get_date_range(
    start_date: Optional[date],
    end_date: Optional[date],
    date_range: Optional[str],
    db: Session = None,
    crop_id: Optional[int] = None,
) -> tuple[date, date]:
    if start_date and end_date:
        return start_date, end_date

    ref_date = date.today()
    if db is not None:
        q = db.query(func.max(MarketPrice.date))
        if crop_id:
            q = q.filter(MarketPrice.crop_id == crop_id)
        latest = q.scalar()
        if latest:
            ref_date = latest

    if date_range and date_range in RANGE_MAP:
        days = RANGE_MAP[date_range]
        if date_range == "all":
            min_q = db.query(func.min(MarketPrice.date)) if db is not None else None
            if min_q is not None and crop_id:
                min_q = min_q.filter(MarketPrice.crop_id == crop_id)
            earliest = min_q.scalar() if min_q is not None else None
            if earliest:
                return earliest, ref_date
        return ref_date - timedelta(days=days), ref_date

    return ref_date - timedelta(days=365), ref_date


@router.get("/stats", response_model=PriceStats)
def price_stats(
    crop_id: int,
    market_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    date_range: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Get summary statistics (avg, min, max, latest, change %) for a crop/market."""
    sd, ed = get_date_range(start_date, end_date, date_range, db=db, crop_id=crop_id)

    base_filter = [
        MarketPrice.crop_id == crop_id,
        MarketPrice.date >= sd,
        MarketPrice.date <= ed,
    ]
    if market_id:
        base_filter.append(MarketPrice.market_id == market_id)

    daily = db.query(
        MarketPrice.date,
        func.avg(MarketPrice.modal_price).label("avg_modal"),
        func.min(MarketPrice.modal_price).label("min_modal"),
        func.max(MarketPrice.modal_price).label("max_modal"),
        func.avg(MarketPrice.arrival_qty).label("avg_arrival"),
        func.count(MarketPrice.id).label("cnt"),
    ).filter(*base_filter).group_by(MarketPrice.date).order_by(MarketPrice.date).all()

    if not daily:
        raise HTTPException(status_code=404, detail="No price data found for the given filters")

    total_records = sum(int(r.cnt) for r in daily)
    # Weighted average across all observations
    total_sum = sum(float(r.avg_modal) * int(r.cnt) for r in daily)
    avg_price = total_sum / total_records
    min_price = min(float(r.min_modal) for r in daily)
    max_price = max(float(r.max_modal) for r in daily)
    first_price = float(daily[0].avg_modal)
    latest_price = float(daily[-1].avg_modal)
    change_pct = ((latest_price - first_price) / first_price * 100) if first_price > 0 else 0.0

    arrivals = [float(r.avg_arrival) for r in daily if r.avg_arrival is not None]
    avg_arrival = round(sum(arrivals) / len(arrivals), 1) if arrivals else None

    return PriceStats(
        average_price=round(avg_price, 2),
        min_price=round(min_price, 2),
        max_price=round(max_price, 2),
        latest_price=round(latest_price, 2),
        price_change_pct=round(change_pct, 2),
        record_count=total_records,
        avg_arrival_qty=avg_arrival,
        start_date=daily[0].date,
        end_date=daily[-1].date,
    )


@router.get("/price-trend", response_model=List[TrendPoint])
def price_trend(
    crop_id: int,
    market_id: Optional[int] = None,
    date_range: str = "3m",
    db: Session = Depends(get_db),
):
    """Get historical modal price trend; aggregates cleanly by date when All Markets is selected."""
    sd, ed = get_date_range(None, None, date_range, db=db, crop_id=crop_id)

    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    crop_name = crop.name if crop else None

    if market_id:
        market = db.query(Market).filter(Market.id == market_id).first()
        market_name = market.name if market else None
        results = db.query(MarketPrice).filter(
            MarketPrice.crop_id == crop_id,
            MarketPrice.market_id == market_id,
            MarketPrice.date >= sd,
            MarketPrice.date <= ed,
        ).order_by(MarketPrice.date).all()

        if not results:
            raise HTTPException(status_code=404, detail="No price data found")

        return [
            TrendPoint(
                date=r.date,
                price=round(r.modal_price, 2),
                min_price=round(r.min_price, 2),
                max_price=round(r.max_price, 2),
                arrival_qty=round(r.arrival_qty, 1) if r.arrival_qty is not None else None,
                crop=crop_name,
                market=market_name,
            )
            for r in results
        ]

    # Aggregated daily view across all markets
    rows = db.query(
        MarketPrice.date,
        func.avg(MarketPrice.modal_price).label("modal_avg"),
        func.min(MarketPrice.min_price).label("min_p"),
        func.max(MarketPrice.max_price).label("max_p"),
        func.sum(MarketPrice.arrival_qty).label("arr_sum"),
    ).filter(
        MarketPrice.crop_id == crop_id,
        MarketPrice.date >= sd,
        MarketPrice.date <= ed,
    ).group_by(MarketPrice.date).order_by(MarketPrice.date).all()

    if not rows:
        raise HTTPException(status_code=404, detail="No price data found")

    return [
        TrendPoint(
            date=r.date,
            price=round(float(r.modal_avg), 2),
            min_price=round(float(r.min_p), 2),
            max_price=round(float(r.max_p), 2),
            arrival_qty=round(float(r.arr_sum), 1) if r.arr_sum is not None else None,
            crop=crop_name,
            market="All Markets",
        )
        for r in rows
    ]


@router.get("/market-comparison", response_model=List[MarketComparisonRow])
def market_comparison(
    crop_id: int,
    market_ids: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    date_range: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Compare prices across markets for a given crop using efficient aggregation."""
    sd, ed = get_date_range(start_date, end_date, date_range or "3m", db=db, crop_id=crop_id)

    base_filter = [
        MarketPrice.crop_id == crop_id,
        MarketPrice.date >= sd,
        MarketPrice.date <= ed,
    ]
    if market_ids:
        mids = [int(x) for x in market_ids.split(",") if x.strip()]
        if mids:
            base_filter.append(MarketPrice.market_id.in_(mids))

    agg_rows = db.query(
        Market.id,
        Market.name,
        func.avg(MarketPrice.modal_price).label("avg_price"),
        func.min(MarketPrice.modal_price).label("min_price"),
        func.max(MarketPrice.modal_price).label("max_price"),
        func.count(MarketPrice.id).label("record_count"),
        func.max(MarketPrice.date).label("latest_date"),
    ).join(
        Market, MarketPrice.market_id == Market.id
    ).filter(*base_filter).group_by(Market.id, Market.name).order_by(
        func.avg(MarketPrice.modal_price).desc()
    ).all()

    if not agg_rows:
        raise HTTPException(status_code=404, detail="No comparison data found")

    # Fetch latest modal prices in one query
    latest_subq = db.query(
        MarketPrice.market_id,
        func.max(MarketPrice.date).label("max_date"),
    ).filter(*base_filter).group_by(MarketPrice.market_id).subquery()

    latest_rows = db.query(MarketPrice.market_id, MarketPrice.modal_price).join(
        latest_subq,
        (MarketPrice.market_id == latest_subq.c.market_id)
        & (MarketPrice.date == latest_subq.c.max_date),
    ).filter(MarketPrice.crop_id == crop_id).all()
    latest_map = {r[0]: round(float(r[1]), 2) for r in latest_rows}

    return [
        MarketComparisonRow(
            market_id=r.id,
            market=r.name,
            avg_price=round(float(r.avg_price), 2),
            min_price=round(float(r.min_price), 2),
            max_price=round(float(r.max_price), 2),
            latest_price=latest_map.get(r.id, 0.0),
            record_count=int(r.record_count),
        )
        for r in agg_rows
    ]


@router.get("/seasonal", response_model=List[SeasonalRow])
def seasonal_analysis(
    crop_id: int,
    market_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    date_range: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Get average price by month to identify seasonal patterns."""
    sd, ed = get_date_range(start_date, end_date, date_range or "1y", db=db, crop_id=crop_id)

    query = db.query(
        func.extract("month", MarketPrice.date).label("month"),
        func.avg(MarketPrice.modal_price).label("avg_price"),
        func.min(MarketPrice.modal_price).label("min_price"),
        func.max(MarketPrice.modal_price).label("max_price"),
        func.count(MarketPrice.id).label("count"),
    ).filter(
        MarketPrice.crop_id == crop_id,
        MarketPrice.date >= sd,
        MarketPrice.date <= ed,
    )
    if market_id:
        query = query.filter(MarketPrice.market_id == market_id)

    results = query.group_by("month").order_by("month").all()
    if not results:
        raise HTTPException(status_code=404, detail="No seasonal data found")

    return [
        SeasonalRow(
            month=int(r[0]),
            month_name=MONTH_NAMES[int(r[0]) - 1],
            avg_price=round(float(r[1]), 2),
            min_price=round(float(r[2]), 2),
            max_price=round(float(r[3]), 2),
            record_count=int(r[4]),
        )
        for r in results
    ]


def _fmt_indian(num: int) -> str:
    """Format integer using Indian numbering system (e.g., 1,13,925)."""
    s = str(abs(int(num)))
    if len(s) <= 3:
        out = s
    else:
        last3 = s[-3:]
        rest = s[:-3]
        parts = []
        while len(rest) > 2:
            parts.append(rest[-2:])
            rest = rest[:-2]
        if rest:
            parts.append(rest)
        out = ",".join(reversed(parts)) + "," + last3
    return f"-{out}" if num < 0 else out


@router.get("/insights", response_model=List[Insight])
def get_insights(
    crop_id: Optional[int] = None,
    market_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    """Generate smart insights from historical data."""
    insights: List[Insight] = []

    if not crop_id:
        total_crops = db.query(Crop).count()
        total_markets = db.query(Market).count()
        total_prices = db.query(MarketPrice).count()
        insights.append(Insight(
            type="system",
            title="Data Coverage",
            message=f"Tracking {_fmt_indian(total_prices)} historical price records across {total_crops} crops and {total_markets} Gujarat APMC markets.",
            severity="info",
        ))

        # Find highest moving crop over last 90 days
        latest_date = db.query(func.max(MarketPrice.date)).scalar()
        if latest_date:
            cutoff_recent = latest_date - timedelta(days=30)
            cutoff_prev = latest_date - timedelta(days=90)
            crops = db.query(Crop).all()
            best_gain = None
            for c in crops:
                recent_avg = db.query(func.avg(MarketPrice.modal_price)).filter(
                    MarketPrice.crop_id == c.id,
                    MarketPrice.date > cutoff_recent,
                ).scalar()
                prev_avg = db.query(func.avg(MarketPrice.modal_price)).filter(
                    MarketPrice.crop_id == c.id,
                    MarketPrice.date >= cutoff_prev,
                    MarketPrice.date <= cutoff_recent,
                ).scalar()
                if recent_avg and prev_avg and prev_avg > 0:
                    pct = (float(recent_avg) - float(prev_avg)) / float(prev_avg) * 100
                    if best_gain is None or pct > best_gain[1]:
                        best_gain = (c.name, pct, float(recent_avg))
            if best_gain:
                insights.append(Insight(
                    type="price",
                    title="Top Price Mover (30d vs 90d)",
                    message=f"{best_gain[0]} shows the strongest short-term momentum ({best_gain[1]:+.1f}%), averaging ₹{best_gain[2]:,.0f}/qtl recently.",
                    severity="positive" if best_gain[1] >= 0 else "warning",
                ))

        # Best overall market comparison insight on top crop
        first_crop = db.query(Crop).order_by(Crop.id).first()
        if first_crop:
            m_rows = db.query(
                Market.name,
                func.avg(MarketPrice.modal_price).label("avg_p"),
            ).join(Market, MarketPrice.market_id == Market.id).filter(
                MarketPrice.crop_id == first_crop.id
            ).group_by(Market.name).order_by(func.avg(MarketPrice.modal_price).desc()).all()
            if len(m_rows) >= 2:
                insights.append(Insight(
                    type="market",
                    title=f"{first_crop.name} Market Spread",
                    message=f"{m_rows[0][0]} averages ₹{float(m_rows[0][1]):,.0f}/qtl vs ₹{float(m_rows[-1][1]):,.0f}/qtl in {m_rows[-1][0]}. Compare markets before dispatch.",
                    severity="info",
                ))
        return insights

    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not crop:
        raise HTTPException(status_code=404, detail="Crop not found")

    base_filter = [MarketPrice.crop_id == crop_id]
    if market_id:
        base_filter.append(MarketPrice.market_id == market_id)

    daily = db.query(
        MarketPrice.date,
        func.avg(MarketPrice.modal_price).label("avg_p"),
    ).filter(*base_filter).group_by(MarketPrice.date).order_by(MarketPrice.date).all()

    if len(daily) < 2:
        insights.append(Insight(
            type="price",
            title="Insufficient Data",
            message=f"Not enough price data available for {crop.name} to generate insights.",
            severity="warning",
        ))
        return insights

    recent = daily[-30:] if len(daily) >= 30 else daily[len(daily) // 2:]
    earlier = daily[-60:-30] if len(daily) >= 60 else daily[:len(daily) // 2]
    recent_avg = sum(float(r.avg_p) for r in recent) / len(recent)
    earlier_avg = sum(float(r.avg_p) for r in earlier) / len(earlier)
    change = ((recent_avg - earlier_avg) / earlier_avg * 100) if earlier_avg > 0 else 0

    if change > 2:
        insights.append(Insight(
            type="price",
            title="Upward Momentum",
            message=f"{crop.name} modal price averaged ₹{recent_avg:,.0f}/qtl recently, up {change:.1f}% vs the prior 30-day window.",
            severity="positive",
        ))
    elif change < -2:
        insights.append(Insight(
            type="price",
            title="Downward Pressure",
            message=f"{crop.name} modal price averaged ₹{recent_avg:,.0f}/qtl recently, down {abs(change):.1f}% vs the prior 30-day window.",
            severity="warning",
        ))
    else:
        insights.append(Insight(
            type="price",
            title="Price Stability",
            message=f"{crop.name} prices have stayed steady around ₹{recent_avg:,.0f}/qtl ({change:+.1f}% short-term change).",
            severity="info",
        ))

    # Volatility across last 1 year
    latest_d = daily[-1].date
    yr_prices = [float(r.avg_p) for r in daily if r.date >= latest_d - timedelta(days=365)]
    if yr_prices:
        avg_p = sum(yr_prices) / len(yr_prices)
        volatility = ((max(yr_prices) - min(yr_prices)) / avg_p * 100) if avg_p > 0 else 0
        insights.append(Insight(
            type="risk",
            title="1-Year Volatility",
            message=f"Annual spread of {volatility:.1f}% (₹{min(yr_prices):,.0f} – ₹{max(yr_prices):,.0f}/qtl).",
            severity="warning" if volatility > 25 else "info" if volatility > 12 else "positive",
        ))

    if not market_id:
        market_data = db.query(
            Market.name,
            func.avg(MarketPrice.modal_price).label("avg"),
        ).join(Market, MarketPrice.market_id == Market.id).filter(
            MarketPrice.crop_id == crop_id
        ).group_by(Market.name).order_by(func.avg(MarketPrice.modal_price).desc()).all()

        if len(market_data) >= 2:
            best, worst = market_data[0], market_data[-1]
            diff_pct = ((float(best[1]) - float(worst[1])) / float(worst[1]) * 100) if worst[1] else 0
            insights.append(Insight(
                type="market",
                title="Best Historical Market",
                message=f"{best[0]} commands {diff_pct:.1f}% higher average prices for {crop.name} than {worst[0]}.",
                severity="info",
            ))

    monthly = db.query(
        func.extract("month", MarketPrice.date).label("m"),
        func.avg(MarketPrice.modal_price).label("avg"),
    ).filter(*base_filter).group_by("m").all()

    if len(monthly) >= 6:
        mp = sorted([(int(r[0]), float(r[1])) for r in monthly], key=lambda x: x[1], reverse=True)
        insights.append(Insight(
            type="seasonal",
            title="Seasonal Peak & Dip",
            message=f"Historically peaks in {MONTH_NAMES[mp[0][0] - 1]} (₹{mp[0][1]:,.0f}/qtl) and dips in {MONTH_NAMES[mp[-1][0] - 1]} (₹{mp[-1][1]:,.0f}/qtl).",
            severity="info",
        ))

    return insights


@router.get("/dashboard", response_model=DashboardOverview)
def dashboard_overview(db: Session = Depends(get_db)):
    """Get aggregated overview stats and latest crop price snapshots."""
    total_crops = db.query(Crop).count()
    total_markets = db.query(Market).count()
    total_prices = db.query(MarketPrice).count()
    latest = db.query(func.max(MarketPrice.date)).scalar()

    from app.config import get_settings
    settings = get_settings()

    snapshots: List[CropSnapshotItem] = []
    if latest:
        prev_window_start = latest - timedelta(days=30)
        crops = db.query(Crop).order_by(Crop.name).all()
        for crop in crops:
            crop_latest_date = db.query(func.max(MarketPrice.date)).filter(
                MarketPrice.crop_id == crop.id
            ).scalar()
            if not crop_latest_date:
                continue

            latest_avg = db.query(func.avg(MarketPrice.modal_price)).filter(
                MarketPrice.crop_id == crop.id,
                MarketPrice.date == crop_latest_date,
            ).scalar()

            prev_avg = db.query(func.avg(MarketPrice.modal_price)).filter(
                MarketPrice.crop_id == crop.id,
                MarketPrice.date >= prev_window_start,
                MarketPrice.date < crop_latest_date,
            ).scalar()

            lp = float(latest_avg or 0)
            pp = float(prev_avg or lp)
            chg = ((lp - pp) / pp * 100) if pp > 0 else 0.0

            spark_rows = db.query(
                func.avg(MarketPrice.modal_price).label("avg_p"),
            ).filter(
                MarketPrice.crop_id == crop.id,
            ).group_by(MarketPrice.date).order_by(MarketPrice.date.desc()).limit(12).all()
            sparkline = [round(float(r.avg_p), 2) for r in reversed(spark_rows)]

            snapshots.append(
                CropSnapshotItem(
                    crop_id=crop.id,
                    crop_name=crop.name,
                    category=crop.category,
                    season=crop.season,
                    latest_price=round(lp, 2),
                    prev_price=round(pp, 2),
                    change_pct=round(chg, 2),
                    latest_date=crop_latest_date,
                    sparkline=sparkline,
                )
            )

    return DashboardOverview(
        total_crops=total_crops,
        total_markets=total_markets,
        total_price_records=total_prices,
        latest_update=str(latest) if latest else None,
        data_source=settings.DATA_SOURCE,
        crop_snapshots=snapshots,
    )
