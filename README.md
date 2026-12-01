# F1 Results Predictor

A full-stack Machine Learning Formula 1 race prediction app built with **React + Vite + Tailwind CSS + Recharts**, **FastAPI**, **FastF1**, **scikit-learn**, and **XGBoost**.

## Features

- **Predict Page**: Select any Year & Grand Prix (2018–2024) to get Predicted Podium cards (P1/P2/P3), Predicted Top 10 table, Top 5 Win/Podium/Top-5 probability bars, and an interactive **What-If Grid Simulator**.
- **Backtest Page**: Compare Predicted Top 10 vs Actual Top 10 side-by-side with exact accuracy scores (`Top 10 hits`, `Podium hits`, `Winner accuracy`, `MAE`) and a Predicted vs Actual scatter plot.
- **Driver Insight Page**: Driver form chart (last 5 races), circuit history, strengths, and podium probability explanation.
- **Model Insights Page**: Dataset size, 2023 out-of-sample MAE, Top-3 & Winner accuracy, Feature Importance chart, Learning Curve chart, and one-click **Retrain** button.

## Project Structure

```text
f1-results-predictor/
  backend/
    main.py          # FastAPI server & API routes
    data_loader.py   # FastF1 dataset builder & cache manager
    features.py      # 16 pre-race engineered features
    model.py         # XGBoost (or RandomForest fallback) train, predict, whatif, backtest
  models/
    model.pkl        # Saved trained model bundle
  data/
    dataset.csv      # Engineered 2018-2024 dataset
    cache/           # FastF1 cache (gitignored)
  frontend/
    src/
      App.jsx
      pages/
        Predict.jsx
        Backtest.jsx
        DriverInsight.jsx
        ModelInsights.jsx
      components/
        PodiumCard.jsx
        PredictionTable.jsx
        ProbabilityBar.jsx
  vercel.json        # Vercel Services config (app + frontend)
  .python-version    # Pins Python 3.12 (Vercel default runtime)
  .gitignore
  requirements.txt
  README.md
```

## Setup & Run

### 1. Install & Start Backend (`http://localhost:8000`)
From `f1-results-predictor/`:
```bash
pip install -r requirements.txt
python -m backend.main
```

### 2. Install & Start Frontend (`http://localhost:5173`)
In a separate terminal from `f1-results-predictor/`:
```bash
cd frontend && npm install && npm run dev
```

## Push to GitHub

From `f1-results-predictor/`:
```bash
git add .
git commit -m "Initial commit: F1 Results Predictor"
git branch -M main
git remote add origin https://github.com/<your-username>/f1-results-predictor.git
git push -u origin main
```
*(`data/cache/`, `frontend/node_modules/`, `frontend/dist/`, and `.env` are excluded via `.gitignore`; `data/dataset.csv` and `models/model.pkl` are included so deployments start ready.)*

## Deploy to Vercel (Multi-Service Project)

1. Push this repository to GitHub.
2. Import the repository at [vercel.com/new](https://vercel.com/new) (Root Directory: `./`).
3. Deploy! `vercel.json` configures two Vercel Services:
   - `app` (`root: "."`, `framework: "fastapi"`, `entrypoint: "backend/main.py"`) exposed at `/api/*`
   - `frontend` (`root: "frontend"`, `framework: "vite"`) exposed at `/*`
4. Run `vercel dev` locally to test both services with Vercel routing.

> **Note on Python ML Bundle Size:** `xgboost`, `scikit-learn`, `scipy`, `fastf1`, and `matplotlib` are large packages. If Vercel's Python serverless bundle limit is exceeded on your plan, deploy the FastAPI backend (`uvicorn backend.main:app --host 0.0.0.0 --port $PORT`) on Render or Railway and deploy `frontend/` on Vercel.

## API Endpoints

- `POST /api/train` — Build dataset (if needed), train on 2018–2022, evaluate on 2023, save `/models/model.pkl`
- `POST /api/predict` — `{ "year": 2023, "event": "Austrian GP" }`
- `POST /api/predict-whatif` — `{ "year": 2023, "event": "Austrian GP", "driver": "VER", "new_grid": 5 }`
- `GET /api/backtest?year=2023&event=Austrian GP`
- `GET /api/driver-insight?driver=VER&year=2023&event=Austrian GP`
- `GET /api/model-info`
- `GET /api/events`
