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

## Model Training, Train/Test Split & Testing Report

### 1. How the Model Is Trained
- **Leak-Free Chronological Feature Engineering** ([backend/features.py](backend/features.py)): All 16 input features are computed strictly **before** each race starts in chronological order (`year`, `round`). Championship points, rolling last-5 finishes/qualifying, and circuit histories update **after** each race finishes so no future race data leaks into training or testing.
- **Dual-Model Architecture** ([backend/model.py](backend/model.py)):
  - **Regression (`XGBRegressor`)**: Predicts race finishing position (`1–20`) using `n_estimators=150`, `max_depth=3`, `learning_rate=0.04`, `min_child_weight=8`, `subsample=0.85`, `colsample_bytree=0.85`, `reg_alpha=1.0`, `reg_lambda=5.0`, and domain monotonic constraints on qualifying position, starting grid, championship points, constructor points, and last-5 form.
  - **Classification (`XGBClassifier`)**: Separate calibrated classifiers predict **Podium (Top 3)**, **Win (P1)**, and **Top 5** probabilities (`eval_metric="logloss"`).
  - Automatic fallback to scikit-learn `RandomForestRegressor` / `RandomForestClassifier` if `xgboost` is unavailable.
  - Saved artifact: `models/model.pkl` (retrained on demand via `POST /api/train`).

### 2. Dataset & Train/Test Split Ratio
Built from FastF1 / Ergast across **2018–2024** (**149 races, 2,979 driver-races**):

| Split | Seasons | Races | Driver-Races | Ratio (Train+Test) | Ratio (Full Dataset) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Train Set** | 2018–2022 | 103 | 2,060 | **82.4%** | 69.2% |
| **Test Set (Out-of-Sample)** | 2023 | 22 | 440 | **17.6%** | 14.8% |
| **Inference / Holdout** | 2024 | 24 | 479 | — | 16.1% |

### 3. Testing Report (Out-of-Sample 2023 Season: 22 Races, 440 Driver-Races)

#### Overall Metrics
| Metric | Value |
| :--- | :--- |
| **Position MAE** | **3.387** positions |
| **Position RMSE** | **4.364** positions |
| **Position $R^2$** | **0.427** |
| **Exact Winner Accuracy (P1)** | **68.2%** (15 / 22 races) |
| **Top 3 Set Accuracy** | **66.7%** |
| **Podium Classifier Accuracy** | **90.0%** |
| **Podium Classifier ROC-AUC** | **0.923** |

#### Podium Classifier Report (Top 3 vs P4–P20)
| Class | Precision | Recall | F1-Score | Support |
| :--- | :---: | :---: | :---: | :---: |
| **Non-Podium (P4–P20)** | 0.934 | 0.949 | 0.942 | 374 |
| **Podium (P1–P3)** | 0.683 | 0.621 | 0.651 | 66 |
| **Weighted Avg / Accuracy** | **0.897** | **0.900** | **0.898** | **440** |

#### Learning Curve (2018–2022 Train vs 2023 Test MAE)
| Train Fraction | Samples | Train MAE | 2023 Test MAE |
| :---: | :---: | :---: | :---: |
| 20% | 412 | 3.111 | 3.745 |
| 40% | 824 | 3.063 | 3.459 |
| 60% | 1,236 | 3.116 | 3.338 |
| 80% | 1,648 | 3.150 | 3.356 |
| 100% | 2,060 | 3.180 | 3.387 |

#### Feature Importance (XGBoost Regressor)
| Rank | Feature | Importance |
| :---: | :--- | :---: |
| 1 | Qualifying Position | 52.25% |
| 2 | Starting Grid Position | 17.52% |
| 3 | Driver Avg Qualifying (Last 5) | 5.44% |
| 4 | Driver Avg Finish (Last 5) | 5.10% |
| 5 | Constructor Points | 4.21% |
| 6 | Driver Championship Points | 2.45% |
| 7 | Team Avg Finish at Track | 1.74% |
| 8 | Driver Best Finish at Track | 1.69% |
| 9 | Driver Avg Finish at Track | 1.62% |
| 10 | Rain Chance | 1.60% |
| 11 | Driver Experience (Races) | 1.51% |
| 12 | Track Temperature | 1.49% |
| 13 | Track Type | 1.42% |
| 14 | Air Temperature | 1.20% |
| 15 | Starting Tire Compound | 0.78% |
| 16 | Home Race | 0.00% |

#### Demo Backtest: 2023 Austrian Grand Prix
- **Score**: `9/10` in Top 10 correct, `2/3` podium correct, **Winner correct** (`VER`), Race MAE: **2.6** positions.

## API Endpoints

- `POST /api/train` — Build dataset (if needed), train on 2018–2022, evaluate on 2023, save `/models/model.pkl`
- `POST /api/predict` — `{ "year": 2023, "event": "Austrian GP" }`
- `POST /api/predict-whatif` — `{ "year": 2023, "event": "Austrian GP", "driver": "VER", "new_grid": 5 }`
- `GET /api/backtest?year=2023&event=Austrian GP`
- `GET /api/driver-insight?driver=VER&year=2023&event=Austrian GP`
- `GET /api/model-info`
- `GET /api/events`
