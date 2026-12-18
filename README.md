# 🌾 KrishiPrice

**APMC Price Trend & Agricultural Profit Decision Support System**

*"A Web-Based Agricultural Market Price Analytics and Profit Decision Support System Using Python and React.js"*

College of Agricultural Information Technology (CAIT), Anand Agricultural University (AAU), Anand, Gujarat, India

---

## 📋 Project Overview

KrishiPrice is a full-stack web application that analyzes historical agricultural market prices and combines them with farm production economics. It helps users understand:

- Historical crop price trends
- Market-wise price differences
- Seasonal price patterns
- ML-based future price estimates (Random Forest)
- Expected farm revenue and profit
- Break-even price
- What-if financial scenarios

**Core differentiator:** Market Price Analytics + Farm Economics + ML Forecast + What-If Sensitivity in one connected pipeline.

---

## 🏗️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React.js, Vite, Tailwind CSS, React Router, Axios, Recharts |
| Backend | Python 3.12, FastAPI, Pydantic, SQLAlchemy |
| Database | SQLite (dev) / PostgreSQL (production) — switchable via env var |
| ML | scikit-learn (Random Forest Regressor) |
| PDF | ReportLab |
| Auth | JWT, bcrypt |

---

## 📁 Project Structure

```
krishiprice/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI entry point
│   │   ├── config.py            # Settings (env-based)
│   │   ├── database.py          # SQLAlchemy engine & session
│   │   ├── auth.py              # JWT + bcrypt authentication
│   │   ├── models/              # 8 ORM models
│   │   ├── schemas/             # Pydantic request/response schemas
│   │   ├── routers/
│   │   │   ├── auth.py          # Register, Login, /me
│   │   │   ├── crops.py         # Crop CRUD (admin)
│   │   │   ├── markets.py       # Market CRUD (admin)
│   │   │   ├── prices.py        # Price list + CSV import
│   │   │   ├── analytics.py     # Stats, trend, comparison, seasonal, insights, dashboard
│   │   │   ├── profit.py        # Profit calculator
│   │   │   ├── whatif.py        # What-if scenario analysis
│   │   │   ├── forecast.py      # ML forecast API
│   │   │   └── exports.py       # CSV + PDF export
│   │   └── ml/
│   │       ├── preprocessing.py # Data cleaning, outlier detection
│   │       ├── features.py      # Feature engineering (lag, rolling, cyclical)
│   │       ├── train.py         # Random Forest training
│   │       ├── predict.py       # Iterative forecast prediction
│   │       ├── evaluate.py      # MAE, RMSE, MAPE, R²
│   │       └── models/          # Saved .joblib model artifacts
│   ├── data/
│   │   ├── seed_crops.csv       # 7 crops
│   │   ├── seed_markets.csv     # 5 Gujarat markets
│   │   └── seed_prices.csv      # 113,925 price records (10 years: 2015–2025)
│   │   ├── seed_data.py             # Seed CSV generator (10-year dataset)
│   ├── seed_db.py               # Database seeder
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/                 # Axios + endpoint wrappers
│   │   ├── context/             # AuthContext
│   │   ├── components/
│   │   │   ├── layout/          # Navbar, Sidebar, AppShell
│   │   │   └── ui/              # Card, Button, Input, Chart components
│   │   ├── pages/               # 11 pages
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Markets.jsx
│   │   │   ├── PriceAnalysis.jsx
│   │   │   ├── Forecast.jsx
│   │   │   ├── ProfitPlanner.jsx
│   │   │   ├── WhatIf.jsx
│   │   │   ├── DataImport.jsx
│   │   │   ├── Admin.jsx
│   │   │   └── Profile.jsx
│   │   ├── App.jsx              # Router
│   │   └── main.jsx             # Entry point
│   ├── vite.config.js
│   └── package.json
└── README.md
```

---

## 🚀 Quick Start

### Prerequisites
- Python 3.10+
- Node.js 18+

### Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
# venv\Scripts\activate   # Windows

# Install dependencies
pip install -r requirements.txt

# Generate seed data (CSV files)
python seed_data.py

# Initialize database and seed data
python seed_db.py

# Start the server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API available at `http://localhost:8000`
Swagger docs at `http://localhost:8000/docs`

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend available at `http://localhost:5173`

### Default Admin Account

```
Email: admin@krishiprice.in
Password: admin123
```

---

## 📊 Database Schema (8 Tables)

| Table | Purpose |
|---|---|
| `users` | Registered users (farmer, researcher, admin) |
| `crops` | Crop master data (name, category, unit, season) |
| `markets` | APMC market master data (name, district, state) |
| `market_prices` | Daily price observations (min/max/modal, arrivals) |
| `farms` | Saved profit-planner sessions |
| `farm_costs` | Cost breakdown per farm (8 cost categories) |
| `forecasts` | Cached forecast results |
| `scenarios` | Saved what-if scenarios |

---

## 🔌 API Endpoints

### Auth
- `POST /api/auth/register` — Register new user
- `POST /api/auth/login` — Login, returns JWT
- `GET /api/auth/me` — Current user info

### Crops
- `GET /api/crops/` — List crops
- `POST /api/crops/` — Create crop (admin)
- `PUT /api/crops/{id}` — Update crop (admin)
- `DELETE /api/crops/{id}` — Delete crop (admin)

### Markets
- `GET /api/markets/` — List markets
- `POST /api/markets/` — Create market (admin)
- `PUT /api/markets/{id}` — Update market (admin)
- `DELETE /api/markets/{id}` — Delete market (admin)

### Prices
- `GET /api/prices/` — List prices (filter by crop, market, date)
- `POST /api/prices/` — Add single price (admin)
- `POST /api/prices/import` — Bulk CSV import (admin)

### Analytics
- `GET /api/analytics/stats` — Price statistics (avg, min, max, change %)
- `GET /api/analytics/price-trend` — Historical trend data
- `GET /api/analytics/market-comparison` — Compare markets
- `GET /api/analytics/seasonal` — Monthly average prices
- `GET /api/analytics/insights` — Auto-generated smart insights
- `GET /api/analytics/dashboard` — Aggregated overview

### Profit
- `POST /api/profit/calculate` — Calculate cost, revenue, profit, ROI, break-even
  - Supports 4 price sources: manual, latest, average, forecast

### What-If
- `POST /api/what-if/` — Run multiple scenario comparisons

### Forecast
- `POST /api/forecast/` — Generate ML forecast (trains if needed, caches result)
- `GET /api/forecast/{id}` — Retrieve cached forecast
- `GET /api/forecast/models` — List available models

### Export
- `GET /api/export/prices.csv` — Download price data as CSV
- `GET /api/export/analytics.csv` — Download market comparison as CSV
- `GET /api/export/report.pdf` — Generate PDF report with analysis summary

### System
- `GET /health` — Health check
- `GET /` — API info

---

## 🤖 ML Module

### Architecture
```
backend/app/ml/
├── preprocessing.py   → Data cleaning, IQR outlier capping, interpolation
├── features.py        → Temporal, cyclical, lag, and rolling features
├── train.py           → Random Forest training, model persistence (joblib)
├── predict.py         → Iterative forecast generation
├── evaluate.py        → MAE, RMSE, MAPE, R² metrics
└── models/            → Saved .joblib artifacts
```

### Model: Random Forest Regressor
- **Target:** Modal price (₹/quintal)
- **Features (15):** year, month, day, dayofweek, weekofyear, month_sin/cos, week_sin/cos, price_lag_1/7/30, rolling_mean_7/30, rolling_std_7
- **Training:** Chronological split (80% train, 20% holdout) — never shuffled
- **Prediction:** Iterative — each future prediction feeds into lag features for the next

### Performance (on 10-year seed data — Groundnut, Anand market)

The seed dataset covers 10 years (Jan 2015 – Jun 2025) with 3,804 records per crop-market pair.
The data includes realistic year-over-year inflation (4–5.5% per year), multi-year cyclical
patterns (drought/surplus years), seasonal harvest premiums, and occasional price shocks.

| Crop | MAE (₹) | RMSE (₹) | MAPE (%) | R² |
|---|---|---|---|---|
| Groundnut | 190 | 244 | 2.89 | 0.498 |
| Cotton | 385 | 479 | 4.63 | 0.119 |
| Wheat | 77 | 101 | 3.20 | 0.632 |
| Maize | 59 | 78 | 2.90 | 0.554 |
| Mustard | 202 | 289 | 3.34 | 0.571 |
| Bajra | 71 | 89 | 3.14 | 0.542 |
| Paddy | 85 | 114 | 2.94 | 0.493 |

**Average MAPE across all crops: ~3.3%** — meaning predictions are within ~3.3% of actual prices.

*Note: Cotton's lower R² is expected — cotton prices are influenced by global market factors
not captured in date-based features alone. On real AGMARKNET data with additional exogenous
variables (rainfall, global prices), performance would improve further.*

---

## 📥 CSV Import Format

Required columns: `date, crop, market, min_price, max_price, modal_price`
Optional: `arrival_qty, variety, source`

```csv
date,crop,market,min_price,max_price,modal_price
2024-01-01,Groundnut,Anand,5800,6400,6100
2024-01-02,Groundnut,Anand,5900,6500,6200
```

Validation includes: required columns, date format (YYYY-MM-DD), positive prices, min ≤ modal ≤ max, duplicate detection (within file and database), unknown crop/market checking.

---

## 🎨 Frontend Pages

| Page | Route | Description |
|---|---|---|
| Login | `/login` | JWT-based login |
| Register | `/register` | User registration with role selection |
| Dashboard | `/dashboard` | Overview stats, quick start, smart insights |
| Markets | `/markets` | Browse APMC markets |
| Price Analysis | `/price-analysis` | Trend chart, market comparison, seasonal patterns |
| Forecast | `/forecast` | ML forecast with historical+forecast chart, metrics |
| Profit Planner | `/profit-planner` | Farm cost form, revenue/profit/ROI/break-even |
| What-If Simulator | `/what-if` | Multi-scenario comparison with charts |
| Data Import | `/data-import` | CSV upload with validation summary |
| Admin Panel | `/admin` | Crop/market CRUD (admin only) |
| Profile | `/profile` | User account info |

---

## ✅ Integration Test Results (all passed)

1. Health check ✅
2. User registration ✅
3. User login ✅
4. Crop listing (7 crops) ✅
5. Market listing (5 markets) ✅
6. Price listing with filters ✅
7. Analytics: Price statistics ✅
8. Analytics: Price trend ✅
9. Analytics: Market comparison (5 markets) ✅
10. Analytics: Seasonal analysis (12 months, clear harvest pattern) ✅
11. Analytics: Smart insights (4 generated, 62.9% price increase over decade detected) ✅
12. Dashboard overview (113,925 records) ✅
13. Profit calculator (manual price) ✅
14. Profit calculator (latest market price ₹64.28/kg) ✅
15. What-if scenario analysis ✅
16. ML forecast generation (10-year model, MAPE ~2.9% for Groundnut) ✅
17. Forecast model listing ✅
18. CSV export (prices) ✅
19. CSV export (analytics) ✅
20. PDF report generation ✅
21. Unauthorized access blocked (401) ✅

---

## 📅 6-Week Development Plan (Complete)

| Week | Focus | Status |
|---|---|---|
| **1** | Setup & Foundation | ✅ Complete |
| **2** | Core Backend + Frontend | ✅ Complete |
| **3** | Market Analytics | ✅ Complete |
| **4** | Profit Planner | ✅ Complete |
| **5** | ML Forecast + What-If + Insights | ✅ Complete |
| **6** | Finalization (PDF, export, testing, docs) | ✅ Complete |

---

## ⚠️ Data Source & Disclaimer

**Data source:** AGMARKNET portal (data.gov.in), Open Government License, India.

The current seed dataset is **synthetic demonstration data** based on real AGMARKNET price patterns for Gujarat markets. It was generated because the data.gov.in shared API key was exhausted. Replace with real AGMARKNET data when a personal API key is available.

**Important disclaimers:**
- Market prices fluctuate. Historical trends do not guarantee future prices.
- ML forecasts are estimates, not guaranteed predictions.
- Profit calculations depend on user-entered assumptions.
- This system is a decision-support tool, not professional financial/agricultural advice.

---

## 🔒 Security

- Passwords hashed with bcrypt
- JWT-based authentication
- Role-based authorization (farmer, researcher, admin)
- Input validation via Pydantic
- File validation on CSV import
- Environment variables for all secrets
- CORS configured
- ORM-based database access

---

## 📝 License

Academic project for College of Agricultural Information Technology (CAIT), Anand Agricultural University (AAU). Seed data based on publicly available AGMARKNET data patterns under the Open Government License, India.
