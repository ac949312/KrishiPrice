# Deploying KrishiPrice to Render

This project is pre-configured with `render.yaml` (Blueprint) for deploying both the **FastAPI + MySQL** backend and the **React + Vite** frontend on Render.

## 1. Hosted MySQL Database
Render natively hosts PostgreSQL, so for **MySQL** create a free managed MySQL database on any cloud provider (for example **Aiven**, **Railway**, or **TiDB Cloud**) and copy its MySQL connection URI:
```
mysql+pymysql://<USER>:<PASSWORD>@<HOST>:<PORT>/<DB_NAME>?ssl-mode=REQUIRED
```
*(Standard `mysql://...` URIs are also automatically normalized to `mysql+pymysql://` with SSL handling in `backend/app/database.py`.)*

## 2. Deploy via Render Blueprint
1. Push the `krishiprice` folder to a GitHub repository.
2. In the **Render Dashboard**, click **New + → Blueprint** and select your repository.
3. Render detects `render.yaml` and sets up:
   - **`krishiprice-api`** (Python Web Service using Gunicorn + Uvicorn workers)
   - **`krishiprice-web`** (React Static Site with SPA rewrite `/* -> /index.html`)
4. When prompted for environment variables on `krishiprice-api`:
   - **`DATABASE_URL`**: Paste your hosted MySQL connection URI.
   - **`CORS_ORIGINS`**: Enter your Render frontend URL (e.g. `https://krishiprice-web.onrender.com`).
5. On first startup, `AUTO_SEED=true` automatically creates all 8 MySQL tables, the default admin account (`admin@krishiprice.in` / `admin123`), 7 crops, 5 APMC markets, and the 113,925-record historical dataset.
