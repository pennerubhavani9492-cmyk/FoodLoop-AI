# FoodLoop AI

**Rescue Food. Reduce Waste. Rebuild Hope.**

FoodLoop AI is a full-stack, AI-assisted food surplus prediction, food safety screening, smart donation matching, and redistribution logistics platform connecting food providers (restaurants, hotels, caterers, event organizers) with verified NGOs, shelters, community kitchens, and volunteer couriers.

---

## Architecture & Tech Stack

- **Frontend:** React 18, Vite 6, React Router, Recharts, Lucide React Icons (`frontend/`)
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy 2 ORM, PyJWT, PBKDF2-HMAC-SHA256 password hashing (`backend/`)
- **Database:** SQLite (`foodloop.db`) by default; switchable to PostgreSQL via `FOODLOOP_DATABASE_URL`
- **Machine Learning:** Python, Pandas, NumPy, Scikit-learn (`RandomForestRegressor` for surplus forecasting, `GradientBoostingRegressor` for recipient demand forecasting), Joblib (`backend/app/ai/`)
- **Sample Datasets:** Synthetic demo datasets in `dataset/sample_food_data.csv` and `dataset/sample_demand_data.csv`

---

## Folder Structure

```text
FoodLoop-Ai/
├── backend/
│   ├── app/
│   │   ├── ai/                 # Scikit-learn surplus & demand predictors + joblib artifacts
│   │   ├── routes/             # FastAPI REST endpoints (auth, listings, safety, matching, recipients, volunteers, admin, ai, analytics, notifications)
│   │   ├── services/           # Automated safety screening, weighted matching engine, analytics, notifications
│   │   ├── auth.py             # PBKDF2 password hashing, JWT issuance, RBAC dependencies
│   │   ├── config.py           # Environment configuration
│   │   ├── database.py         # SQLAlchemy engine & session factory
│   │   ├── main.py             # FastAPI app & lifespan initialization
│   │   ├── models.py           # 10 SQLAlchemy tables
│   │   ├── schemas.py          # Pydantic validation models
│   │   └── seed.py             # Demo seed records (fictional demo entities only)
│   ├── tests/
│   │   └── test_api.py         # End-to-end API, RBAC, safety gating, ML & workflow tests
│   ├── .env.example
│   └── requirements.txt
├── dataset/
│   ├── README.md
│   ├── sample_demand_data.csv
│   └── sample_food_data.csv
├── frontend/
│   ├── src/
│   │   ├── assets/             # Editorial food rescue photography
│   │   ├── components/         # Layout, BrandLogo, StatusBadge, Footer
│   │   ├── context/            # AuthContext
│   │   ├── dashboards/         # Provider, Recipient, Volunteer, Admin dashboards
│   │   ├── pages/              # LandingPage, AuthPage, AIIntelligencePage, AnalyticsPage
│   │   ├── services/           # API client
│   │   └── styles/             # Nature-inspired CSS design system
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## Setup & Running Locally

### 1. Backend Setup (FastAPI + ML + SQLite)

```powershell
cd backend
copy .env.example .env
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI documentation will be available at:
- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

### 2. Frontend Setup (React + Vite)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api` and `/uploads` requests to `http://127.0.0.1:8000`.

### 3. Migrating to PostgreSQL

Update `FOODLOOP_DATABASE_URL` in `backend/.env`:

```env
FOODLOOP_DATABASE_URL=postgresql+psycopg2://foodloop_user:your_password@localhost:5432/foodloop_db
```

Install `psycopg2-binary` in your backend virtual environment and restart Uvicorn.

---

## Seeded Demo Accounts (Development Only)

When `FOODLOOP_SEED_DEMO_DATA=true`, the backend initializes fictional demo accounts on first launch:

| Role | Email | Notes |
| --- | --- | --- |
| Food Provider | `kitchen@greenhearth.demo` | Password: `DemoProvider!2026` |
| Food Recipient (Verified) | `intake@hopetable.demo` | Password: `DemoRecipient!2026` |
| Food Recipient (Pending) | `new@meadowshelter.demo` | Password: `DemoRecipient!2026` |
| Volunteer Courier | `driver@foodloop.demo` | Password: `DemoVolunteer!2026` |
| Administrator | Configured via `FOODLOOP_ADMIN_EMAIL` / `FOODLOOP_ADMIN_PASSWORD` in `backend/.env` | Never exposed in frontend code |

---

## Key Safety & AI Integrity Rules

1. **AI Never Certifies Food as Safe:** Automated food safety screening checks category holding windows, storage compatibility, temperature records (flagging bacterial danger zone `5°C–59°C`), packaging seals, and allergen declarations. Qualified human reviewer approval (`admin` role) is strictly required (`safety_verified=True`) before any food listing can be matched or accepted.
2. **Honest ML Metrics & Synthetic Disclosure:** Both the RandomForest surplus predictor and GradientBoosting demand predictor compute held-out test MAE, RMSE, and $R^2$ scores dynamically from `dataset/sample_food_data.csv` and `dataset/sample_demand_data.csv`, and clearly label synthetic training data.
3. **Real Dataset Integration:** Providers or admins can upload custom historical kitchen `.csv` datasets via `POST /api/ai/retrain-surplus` (or the AI Intelligence Centre UI) to retrain the surplus model.
4. **Transparent Weighted Matching:** Recipients are scored using Category Fit (`30%`), Haversine Distance (`25%`), Capacity Fit (`25%`), and Pickup Time Window (`20%`).

---

## Running Automated Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v tests/test_api.py
```

Frontend production build verification:

```powershell
cd frontend
npm run build
```

---

## Core API Endpoints Summary

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `POST /api/listings`, `GET /api/listings/my`, `GET /api/listings/provider-stats`, `POST /api/listings/upload-image`
- `GET /api/safety/pending`, `POST /api/safety/{listing_id}/review`
- `GET /api/matching/{listing_id}/recommendations`, `POST /api/matching/{listing_id}/offer/{recipient_org_id}`
- `GET/PUT /api/recipients/profile`, `GET /api/recipients/available`, `GET /api/recipients/recommended`, `POST /api/recipients/donations/{id}/accept`, `POST /api/recipients/requests/{id}/accept|decline`
- `GET/PUT /api/volunteers/profile`, `GET /api/volunteers/tasks/available`, `GET /api/volunteers/tasks/my`, `POST /api/volunteers/tasks/{id}/claim|pickup|in-transit|deliver`
- `GET /api/admin/overview`, `GET /api/admin/users`, `POST /api/admin/users/{id}/toggle-active`, `GET /api/admin/organizations`, `POST /api/admin/organizations/{id}/verify`
- `POST /api/ai/surplus-predict`, `POST /api/ai/demand-predict`, `GET /api/ai/model-info`, `GET /api/ai/history`, `POST /api/ai/retrain-surplus`
- `GET /api/analytics/public-summary`, `GET /api/analytics/impact`
- `GET /api/notifications`, `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all`
