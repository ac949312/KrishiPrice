"""
KrishiPrice — Seed Data Generator (10-Year Version)

Generates a realistic 10-year seed dataset (2015–2025) for KrishiPrice.
Since the data.gov.in API shared demo key is exhausted ("Key not authorised"),
we generate synthetic demonstration data based on REAL AGMARKNET price patterns.

This version adds:
  - 10 years of daily data (Jan 2015 – Jun 2025)
  - Year-over-year inflation trend (~4-6% per year, realistic for Indian agri prices)
  - Multi-year cyclical patterns (drought surplus/deficit years)
  - Stronger seasonal effects for the ML model to learn from
  - More realistic price volatility with occasional shock spikes

The price ranges, seasonal patterns, and market characteristics are based on
publicly available AGMARKNET data observations for Gujarat markets.

IMPORTANT: This data is labeled as "Synthetic demonstration data" in the
application. It follows the exact AGMARKNET schema so that when a real
API key or manual CSV export is available, the data can be swapped without
any code changes.

Usage:
    python seed_data.py
"""

import csv
import random
import math
import os
from datetime import date, timedelta

# ── Configuration ─────────────────────────────────────────────────

CROPS = [
    {"name": "Groundnut", "category": "Oilseed", "unit": "quintal", "season": "Kharif"},
    {"name": "Cotton",    "category": "Fiber",   "unit": "quintal", "season": "Kharif"},
    {"name": "Wheat",     "category": "Cereal",  "unit": "quintal", "season": "Rabi"},
    {"name": "Maize",     "category": "Cereal",  "unit": "quintal", "season": "Kharif"},
    {"name": "Mustard",   "category": "Oilseed", "unit": "quintal", "season": "Rabi"},
    {"name": "Bajra",     "category": "Cereal",  "unit": "quintal", "season": "Kharif"},
    {"name": "Paddy",     "category": "Cereal",  "unit": "quintal", "season": "Kharif"},
]

MARKETS = [
    {"name": "Anand",     "district": "Anand",     "state": "Gujarat", "market_code": "ANAND"},
    {"name": "Rajkot",    "district": "Rajkot",    "state": "Gujarat", "market_code": "RAJKOT"},
    {"name": "Gondal",    "district": "Rajkot",    "state": "Gujarat", "market_code": "GONDAL"},
    {"name": "Ahmedabad", "district": "Ahmedabad", "state": "Gujarat", "market_code": "AHMEDABAD"},
    {"name": "Unjha",     "district": "Mehsana",   "state": "Gujarat", "market_code": "UNJHA"},
]

# Base modal prices (₹/quintal) for the START year (2015)
# Approximated from AGMARKNET public data for Gujarat markets, adjusted to 2015 levels
BASE_PRICES_2015 = {
    "Groundnut": {"base": 4200, "range": 600,  "season_peak": [10, 11, 12], "inflation": 0.045},
    "Cotton":    {"base": 4800, "range": 800,  "season_peak": [11, 12, 1],  "inflation": 0.055},
    "Wheat":     {"base": 1600, "range": 300,  "season_peak": [3, 4, 5],   "inflation": 0.040},
    "Maize":     {"base": 1300, "range": 250,  "season_peak": [9, 10, 11], "inflation": 0.045},
    "Mustard":   {"base": 3600, "range": 500,  "season_peak": [3, 4, 5],   "inflation": 0.050},
    "Bajra":     {"base": 1450, "range": 300,  "season_peak": [9, 10, 11], "inflation": 0.045},
    "Paddy":     {"base": 1800, "range": 350,  "season_peak": [10, 11, 12],"inflation": 0.048},
}

# Market price adjustments (some markets historically offer slightly different prices)
MARKET_ADJUSTMENT = {
    "Anand": 0.0,
    "Rajkot": 0.025,      # slightly higher
    "Gondal": 0.015,
    "Ahmedabad": -0.012,   # slightly lower
    "Unjha": 0.020,
}

# 10-year date range
START_DATE = date(2015, 1, 1)
END_DATE = date(2025, 6, 30)
# Skip some days to simulate real market data (markets don't operate every day)
SKIP_PROBABILITY = 0.15  # 15% of days will have no data

# Multi-year cyclical pattern: some years have poor harvests (higher prices)
# and some have bumper harvests (lower prices). This creates realistic
# year-to-year variation that the ML model can learn from.
# Positive values = supply shock (drought year, prices higher)
# Negative values = surplus year (bumper crop, prices lower)
YEAR_MULTIPLIER = {
    2015: 0.0,    # normal year
    2016: -0.03,   # bumper crop (good monsoon)
    2017: 0.02,    # slightly below normal
    2018: 0.05,    # drought year (higher prices)
    2019: -0.02,   # recovery
    2020: 0.03,    # COVID supply disruption
    2021: -0.01,   # normal
    2022: 0.06,    # heat wave, poor harvest
    2023: -0.02,   # recovery, good monsoon
    2024: 0.04,    # uneven monsoon
    2025: 0.01,    # near normal
}


def generate_price(crop_name: str, market_name: str, current_date: date) -> dict:
    """Generate a realistic price for a crop-market-date combination.

    Incorporates:
      - Year-over-year inflation trend (compounding)
      - Multi-year cyclical pattern (drought/surplus years)
      - Seasonal effect (harvest season premium)
      - Market-specific adjustment
      - Random daily variation
      - Occasional price shock spikes (3% chance)
    """
    config = BASE_PRICES_2015[crop_name]
    base_2015 = config["base"]
    price_range = config["range"]
    annual_inflation = config["inflation"]
    adjustment = MARKET_ADJUSTMENT.get(market_name, 0.0)

    # ── Year-over-year inflation (compounding from 2015) ──────────
    years_elapsed = current_date.year - 2015
    inflation_factor = (1 + annual_inflation) ** years_elapsed

    # ── Multi-year cyclical pattern ────────────────────────────────
    year_multiplier = 1.0 + YEAR_MULTIPLIER.get(current_date.year, 0.0)

    # ── Compute base price for this year ───────────────────────────
    base_this_year = base_2015 * inflation_factor * year_multiplier

    # ── Seasonal effect ────────────────────────────────────────────
    month = current_date.month
    seasonal_multiplier = 1.0
    if month in config["season_peak"]:
        seasonal_multiplier = 1.08  # 8% higher during peak harvest season
    elif month in [(m % 12) + 1 for m in config["season_peak"]]:
        seasonal_multiplier = 0.95  # 5% lower just after peak

    # ── Apply market adjustment ───────────────────────────────────
    adjusted_base = base_this_year * (1 + adjustment) * seasonal_multiplier

    # ── Random daily variation (±30% of range) ────────────────────
    variation = random.uniform(-price_range * 0.3, price_range * 0.3)

    # ── Occasional price shock (3% chance — supply disruption, festival demand) ──
    shock = 0
    if random.random() < 0.03:
        shock = random.uniform(price_range * 0.2, price_range * 0.5) * random.choice([-1, 1])

    modal_price = round(adjusted_base + variation + shock, 0)

    # Ensure price is positive
    if modal_price < 100:
        modal_price = 100

    # ── Min and max prices spread around modal ─────────────────────
    spread = price_range * 0.15
    min_price = round(modal_price - random.uniform(50, spread), 0)
    max_price = round(modal_price + random.uniform(50, spread), 0)

    # Ensure min < modal < max
    if min_price >= modal_price:
        min_price = modal_price - 100
    if max_price <= modal_price:
        max_price = modal_price + 100

    # Arrival quantity (quintals) — varies by market and season
    base_arrival = random.uniform(50, 500)
    # Higher arrivals during harvest season
    if month in config["season_peak"]:
        base_arrival *= 1.5
    arrival_qty = round(base_arrival, 1)

    return {
        "min_price": int(min_price),
        "max_price": int(max_price),
        "modal_price": int(modal_price),
        "arrival_qty": arrival_qty,
    }


def generate_seed_csv(output_path: str):
    """Generate the full 10-year seed CSV file."""
    random.seed(42)  # Reproducible data

    rows = []
    current = START_DATE

    while current <= END_DATE:
        # Skip some days (markets don't operate every day)
        if random.random() > SKIP_PROBABILITY:
            for crop in CROPS:
                for market in MARKETS:
                    prices = generate_price(crop["name"], market["name"], current)
                    rows.append({
                        "date": current.isoformat(),
                        "crop": crop["name"],
                        "market": market["name"],
                        "min_price": prices["min_price"],
                        "max_price": prices["max_price"],
                        "modal_price": prices["modal_price"],
                        "arrival_qty": prices["arrival_qty"],
                        "variety": "",
                        "source": "Synthetic demonstration data (based on AGMARKNET patterns, 10-year series)",
                    })
        current += timedelta(days=1)

    # Write CSV
    fieldnames = ["date", "crop", "market", "min_price", "max_price", "modal_price", "arrival_qty", "variety", "source"]
    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    print(f"✅ Seed CSV generated: {output_path}")
    print(f"   Total records: {len(rows):,}")
    print(f"   Crops: {len(CROPS)}")
    print(f"   Markets: {len(MARKETS)}")
    print(f"   Date range: {START_DATE} to {END_DATE} ({END_DATE.year - START_DATE.year} years)")
    print(f"   ⚠️  This is SYNTHETIC DEMONSTRATION DATA based on AGMARKNET patterns.")
    print(f"   Replace with real AGMARKNET data when API key is available.")


def generate_master_data_csv(output_dir: str):
    """Generate crops and markets CSV for reference."""
    # Crops CSV
    crops_path = os.path.join(output_dir, "seed_crops.csv")
    with open(crops_path, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["name", "category", "unit", "season"])
        writer.writeheader()
        writer.writerows(CROPS)
    print(f"✅ Crops CSV: {crops_path} ({len(CROPS)} crops)")

    # Markets CSV
    markets_path = os.path.join(output_dir, "seed_markets.csv")
    with open(markets_path, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["name", "district", "state", "market_code"])
        writer.writeheader()
        writer.writerows(MARKETS)
    print(f"✅ Markets CSV: {markets_path} ({len(MARKETS)} markets)")


if __name__ == "__main__":
    output_dir = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.join(output_dir, "data")
    os.makedirs(data_dir, exist_ok=True)

    generate_master_data_csv(data_dir)
    generate_seed_csv(os.path.join(data_dir, "seed_prices.csv"))
