from __future__ import annotations

from typing import Any

import uvicorn
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.data_loader import build_or_load_dataset, get_events_catalog
from backend.model import (
    backtest_race,
    get_driver_insight,
    get_model_info,
    predict_race,
    predict_whatif,
    train_model,
)

app = FastAPI(
    title="F1 Results Predictor API",
    description="Machine Learning F1 Race Results Predictor using FastF1, scikit-learn, and XGBoost.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TrainRequest(BaseModel):
    force_rebuild_data: bool = False


class PredictRequest(BaseModel):
    year: int = Field(default=2023, ge=2018, le=2024)
    event: str = Field(default="Austrian GP", min_length=2)


class WhatIfRequest(BaseModel):
    year: int = Field(default=2023, ge=2018, le=2024)
    event: str = Field(default="Austrian GP", min_length=2)
    driver: str = Field(..., min_length=2)
    new_grid: int = Field(..., ge=1, le=20)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/events")
def api_events() -> dict[str, Any]:
    try:
        df = build_or_load_dataset()
        catalog = get_events_catalog(df)
        years = sorted(catalog.keys(), reverse=True)
        return {"years": years, "events_by_year": catalog}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/train")
def api_train(req: TrainRequest | None = None) -> dict[str, Any]:
    try:
        force = req.force_rebuild_data if req else False
        return train_model(force_rebuild_data=force)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Training failed: {exc}") from exc


@app.post("/api/predict")
def api_predict(req: PredictRequest) -> dict[str, Any]:
    try:
        return predict_race(year=req.year, event_query=req.event)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {exc}") from exc


@app.post("/api/predict-whatif")
def api_predict_whatif(req: WhatIfRequest) -> dict[str, Any]:
    try:
        return predict_whatif(
            year=req.year,
            event_query=req.event,
            driver_code=req.driver,
            new_grid=req.new_grid,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"What-if prediction failed: {exc}") from exc


@app.get("/api/backtest")
def api_backtest(
    year: int = Query(default=2023, ge=2018, le=2024),
    event: str = Query(default="Austrian GP"),
) -> dict[str, Any]:
    try:
        return backtest_race(year=year, event_query=event)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Backtest failed: {exc}") from exc


@app.get("/api/driver-insight")
def api_driver_insight(
    driver: str = Query(default="VER"),
    year: int = Query(default=2023, ge=2018, le=2024),
    event: str = Query(default="Austrian GP"),
) -> dict[str, Any]:
    try:
        return get_driver_insight(driver_code=driver, year=year, event_query=event)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Driver insight failed: {exc}") from exc


@app.get("/api/model-info")
def api_model_info() -> dict[str, Any]:
    try:
        return get_model_info()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Model info failed: {exc}") from exc


if __name__ == "__main__":
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=False)
