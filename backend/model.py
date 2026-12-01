from __future__ import annotations

import os
import pickle
import tempfile
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, mean_absolute_error

from backend.data_loader import (
    build_or_load_dataset,
    ensure_race_fastf1_enriched,
    get_team_color,
    resolve_event_in_dataset,
)
from backend.features import FEATURE_COLUMNS, FEATURE_LABELS, normalize_circuit_key

try:
    from xgboost import XGBClassifier, XGBRegressor
    HAS_XGBOOST = True
except ImportError:
    from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
    HAS_XGBOOST = False

PROJECT_ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = PROJECT_ROOT / "models"
BUNDLED_MODEL_PATH = MODELS_DIR / "model.pkl"


def _writable_model_path() -> Path:
    if os.getenv("VERCEL") or os.getenv("VERCEL_ENV"):
        return Path(tempfile.gettempdir()) / "f1_predictor_model.pkl"
    try:
        MODELS_DIR.mkdir(parents=True, exist_ok=True)
        return BUNDLED_MODEL_PATH
    except OSError:
        return Path(tempfile.gettempdir()) / "f1_predictor_model.pkl"


MODEL_PATH = _writable_model_path()

F1_POINTS_BY_POS = {
    1: 25, 2: 18, 3: 15, 4: 12, 5: 10,
    6: 8, 7: 6, 8: 4, 9: 2, 10: 1,
}

_MODEL_CACHE: dict[str, Any] | None = None


def _make_regressor():
    if HAS_XGBOOST:
        return XGBRegressor(
            n_estimators=150,
            max_depth=3,
            learning_rate=0.04,
            min_child_weight=8,
            subsample=0.85,
            colsample_bytree=0.85,
            reg_alpha=1.0,
            reg_lambda=5.0,
            # Enforce domain monotonicity for qualifying, grid, points, and last-5 form
            monotone_constraints=(1, 1, -1, -1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
            random_state=42,
            n_jobs=-1,
        )
    return RandomForestRegressor(
        n_estimators=250,
        max_depth=10,
        min_samples_leaf=3,
        random_state=42,
        n_jobs=-1,
    )


def _make_classifier():
    if HAS_XGBOOST:
        return XGBClassifier(
            n_estimators=150,
            max_depth=3,
            learning_rate=0.04,
            min_child_weight=8,
            subsample=0.85,
            colsample_bytree=0.85,
            reg_lambda=5.0,
            eval_metric="logloss",
            random_state=42,
            n_jobs=-1,
        )
    return RandomForestClassifier(
        n_estimators=250,
        max_depth=10,
        min_samples_leaf=3,
        random_state=42,
        n_jobs=-1,
    )


def _compute_race_level_eval(test_df: pd.DataFrame, preds: np.ndarray, podium_probs: np.ndarray) -> dict[str, Any]:
    eval_df = test_df[["year", "round", "event_name", "driver_code", "finish_pos"]].copy()
    eval_df["pred_score"] = preds
    eval_df["podium_prob"] = podium_probs

    top3_hits = 0
    top3_total = 0
    winner_hits = 0
    num_races = 0

    for (_, _), grp in eval_df.groupby(["year", "round"]):
        if grp.empty:
            continue
        num_races += 1
        pred_ordered = grp.sort_values(["pred_score", "podium_prob"], ascending=[True, False])
        actual_ordered = grp.sort_values("finish_pos", ascending=True)

        pred_top3 = set(pred_ordered["driver_code"].head(3))
        actual_top3 = set(actual_ordered["driver_code"].head(3))
        top3_hits += len(pred_top3 & actual_top3)
        top3_total += 3

        pred_win = pred_ordered["driver_code"].iloc[0]
        actual_win = actual_ordered["driver_code"].iloc[0]
        if pred_win == actual_win:
            winner_hits += 1

    mae = float(mean_absolute_error(test_df["finish_pos"], preds))
    top3_binary_acc = float(accuracy_score((test_df["finish_pos"] <= 3).astype(int), (podium_probs >= 0.5).astype(int)))
    return {
        "mae": round(mae, 3),
        "top3_accuracy": round((top3_hits / top3_total) * 100, 1) if top3_total else 0.0,
        "top3_binary_accuracy": round(top3_binary_acc * 100, 1),
        "winner_accuracy": round((winner_hits / num_races) * 100, 1) if num_races else 0.0,
        "test_races": num_races,
        "test_samples": len(test_df),
    }


def _compute_learning_curve(train_df: pd.DataFrame, test_df: pd.DataFrame) -> list[dict[str, Any]]:
    fractions = [0.2, 0.4, 0.6, 0.8, 1.0]
    curve: list[dict[str, Any]] = []
    X_test = test_df[FEATURE_COLUMNS]
    y_test = test_df["finish_pos"]

    for frac in fractions:
        n = max(40, int(len(train_df) * frac))
        sub = train_df.iloc[:n]
        reg = _make_regressor()
        reg.fit(sub[FEATURE_COLUMNS], sub["finish_pos"])
        train_mae = float(mean_absolute_error(sub["finish_pos"], reg.predict(sub[FEATURE_COLUMNS])))
        val_mae = float(mean_absolute_error(y_test, reg.predict(X_test)))
        curve.append({
            "fraction": f"{int(frac * 100)}%",
            "samples": n,
            "train_mae": round(train_mae, 3),
            "val_mae": round(val_mae, 3),
        })
    return curve


def train_model(force_rebuild_data: bool = False) -> dict[str, Any]:
    """Train XGBoost (or RandomForest fallback) on 2018-2022, evaluate on 2023, and save to /models/model.pkl."""
    global _MODEL_CACHE
    df = build_or_load_dataset(force_rebuild=force_rebuild_data)

    train_df = df[(df["year"] >= 2018) & (df["year"] <= 2022)].copy()
    test_df = df[df["year"] == 2023].copy()

    if train_df.empty or test_df.empty:
        raise RuntimeError("Insufficient training (2018-2022) or testing (2023) data.")

    X_train = train_df[FEATURE_COLUMNS]
    y_train_pos = train_df["finish_pos"]
    y_train_podium = (train_df["finish_pos"] <= 3).astype(int)
    y_train_win = (train_df["finish_pos"] == 1).astype(int)
    y_train_top5 = (train_df["finish_pos"] <= 5).astype(int)

    X_test = test_df[FEATURE_COLUMNS]

    regressor = _make_regressor()
    regressor.fit(X_train, y_train_pos)

    podium_clf = _make_classifier()
    podium_clf.fit(X_train, y_train_podium)

    win_clf = _make_classifier()
    win_clf.fit(X_train, y_train_win)

    top5_clf = _make_classifier()
    top5_clf.fit(X_train, y_train_top5)

    test_preds = regressor.predict(X_test)
    test_podium_probs = podium_clf.predict_proba(X_test)[:, 1]
    eval_metrics = _compute_race_level_eval(test_df, test_preds, test_podium_probs)

    # Feature importance normalized to percentages
    raw_imp = getattr(regressor, "feature_importances_", np.ones(len(FEATURE_COLUMNS)))
    total_imp = float(np.sum(raw_imp)) or 1.0
    feature_importance = [
        {
            "feature": col,
            "label": FEATURE_LABELS.get(col, col),
            "importance": round((float(val) / total_imp) * 100, 2),
        }
        for col, val in zip(FEATURE_COLUMNS, raw_imp)
    ]
    feature_importance.sort(key=lambda x: x["importance"], reverse=True)

    learning_curve = _compute_learning_curve(train_df, test_df)

    total_races = int(df[["year", "round"]].drop_duplicates().shape[0])
    train_races = int(train_df[["year", "round"]].drop_duplicates().shape[0])

    bundle = {
        "model_type": "XGBoost" if HAS_XGBOOST else "RandomForest (scikit-learn fallback)",
        "regressor": regressor,
        "podium_clf": podium_clf,
        "win_clf": win_clf,
        "top5_clf": top5_clf,
        "feature_columns": FEATURE_COLUMNS,
        "metrics": {
            **eval_metrics,
            "training_races": train_races,
            "training_samples": len(train_df),
            "total_dataset_races": total_races,
            "total_dataset_samples": len(df),
            "train_years": "2018-2022",
            "test_year": "2023",
        },
        "feature_importance": feature_importance,
        "learning_curve": learning_curve,
    }

    with MODEL_PATH.open("wb") as f:
        pickle.dump(bundle, f)

    _MODEL_CACHE = bundle
    return {
        "model_type": bundle["model_type"],
        "metrics": bundle["metrics"],
        "feature_importance": bundle["feature_importance"],
        "learning_curve": bundle["learning_curve"],
    }


def load_or_train_model() -> dict[str, Any]:
    global _MODEL_CACHE
    if _MODEL_CACHE is not None:
        return _MODEL_CACHE
    for candidate in (MODEL_PATH, BUNDLED_MODEL_PATH):
        if candidate.exists():
            with candidate.open("rb") as f:
                _MODEL_CACHE = pickle.load(f)
                return _MODEL_CACHE
    train_model(force_rebuild_data=False)
    return _MODEL_CACHE  # type: ignore[return-value]


def _score_race_dataframe(bundle: dict[str, Any], race_df: pd.DataFrame) -> list[dict[str, Any]]:
    """Run regressor + classifiers on a single race DataFrame and return calibrated sorted driver predictions."""
    X = race_df[FEATURE_COLUMNS]
    reg_preds = np.clip(bundle["regressor"].predict(X), 1.0, 20.0)
    raw_podium = bundle["podium_clf"].predict_proba(X)[:, 1]
    raw_win = bundle["win_clf"].predict_proba(X)[:, 1]
    raw_top5 = bundle["top5_clf"].predict_proba(X)[:, 1]

    # Blend classifier probabilities with smooth rank-aware calibration and normalize race totals
    # Softmax over negative predicted position reinforces realistic race probability distribution
    win_exp = np.exp(-0.9 * (reg_preds - np.min(reg_preds)))
    win_soft = win_exp / np.sum(win_exp)
    win_probs = 0.55 * raw_win + 0.45 * win_soft
    win_probs = np.clip(win_probs / np.sum(win_probs), 0.002, 0.96)

    podium_soft = np.clip(1.0 / (1.0 + np.exp((reg_preds - 3.6) * 0.95)), 0.01, 0.97)
    podium_probs = 0.65 * raw_podium + 0.35 * podium_soft
    # Keep total podium mass realistic (~300% across 20 cars) while preserving individual strength
    podium_scale = 3.0 / max(0.5, float(np.sum(podium_probs)))
    podium_probs = np.clip(podium_probs * min(1.35, max(0.75, podium_scale)), 0.01, 0.97)

    top5_soft = np.clip(1.0 / (1.0 + np.exp((reg_preds - 5.6) * 0.85)), 0.01, 0.98)
    top5_probs = 0.6 * raw_top5 + 0.4 * top5_soft

    # Enforce monotonic consistency: win <= podium <= top5
    podium_probs = np.maximum(podium_probs, win_probs)
    top5_probs = np.maximum(top5_probs, podium_probs)

    results: list[dict[str, Any]] = []
    for idx, (_, row) in enumerate(race_df.iterrows()):
        pred_pos_raw = float(reg_preds[idx])
        p_win = round(float(win_probs[idx]) * 100, 1)
        p_pod = round(float(podium_probs[idx]) * 100, 1)
        p_top5 = round(float(top5_probs[idx]) * 100, 1)

        # Confidence combines low distance between grid/form and classifier decisiveness
        pos_clarity = max(0.0, 1.0 - abs(pred_pos_raw - round(pred_pos_raw)) * 1.4)
        prob_clarity = abs(float(podium_probs[idx]) - 0.5) * 2.0
        conf = round(min(97.0, max(52.0, 58.0 + 24.0 * prob_clarity + 15.0 * pos_clarity)), 1)

        team = str(row["team"])
        results.append({
            "driver_code": str(row["driver_code"]),
            "driver_name": str(row["driver_name"]),
            "team": team,
            "team_color": str(row.get("team_color") or get_team_color(team)),
            "qualifying_pos": int(round(float(row["qualifying_pos"]))),
            "grid_pos": int(round(float(row["grid_pos"]))),
            "actual_finish": int(round(float(row["finish_pos"]))),
            "predicted_score": round(pred_pos_raw, 2),
            "win_prob": p_win,
            "podium_prob": p_pod,
            "top5_prob": p_top5,
            "confidence": conf,
            "starting_compound": str(row.get("starting_compound", "Medium")),
            "driver_avg_finish_last5": float(row["driver_avg_finish_last5"]),
            "driver_track_avg_finish": float(row["driver_track_avg_finish"]),
            "driver_champ_points": float(row["driver_champ_points"]),
        })

    # Sort by predicted score (tie-break by podium_prob desc, then grid_pos asc)
    results.sort(key=lambda r: (r["predicted_score"], -r["podium_prob"], r["grid_pos"]))
    for rank, item in enumerate(results, start=1):
        item["predicted_pos"] = rank
        item["points_predicted"] = F1_POINTS_BY_POS.get(rank, 0)

    return results


def _get_race_slice(year: int, event_query: str) -> tuple[pd.DataFrame, pd.DataFrame, str]:
    df = build_or_load_dataset()
    resolved_event = resolve_event_in_dataset(df, year, event_query)
    if not resolved_event:
        raise ValueError(f"Race '{event_query}' not found for season {year}.")
    df = ensure_race_fastf1_enriched(df, year, resolved_event)
    race_df = df[(df["year"] == year) & (df["event_name"] == resolved_event)].copy()
    return df, race_df, resolved_event


def predict_race(year: int, event_query: str) -> dict[str, Any]:
    bundle = load_or_train_model()
    _, race_df, resolved_event = _get_race_slice(year, event_query)
    scored = _score_race_dataframe(bundle, race_df)

    first = race_df.iloc[0]
    race_info = {
        "year": year,
        "event": resolved_event,
        "round": int(first["round"]),
        "country": str(first["country"]),
        "track_type": str(first["track_type"]),
        "air_temp": float(first["air_temp"]),
        "track_temp": float(first["track_temp"]),
        "rain_chance": float(first["rain_chance"]),
    }

    return {
        "race": race_info,
        "model_type": bundle["model_type"],
        "podium": scored[:3],
        "top10": scored[:10],
        "top5_probabilities": scored[:5],
        "all_drivers": scored,
    }


def predict_whatif(year: int, event_query: str, driver_code: str, new_grid: int) -> dict[str, Any]:
    bundle = load_or_train_model()
    _, race_df, resolved_event = _get_race_slice(year, event_query)

    baseline = _score_race_dataframe(bundle, race_df)
    drv_u = driver_code.upper().strip()
    orig_entry = next((d for d in baseline if d["driver_code"] == drv_u), None)
    if orig_entry is None:
        raise ValueError(f"Driver '{driver_code}' did not compete in {year} {resolved_event}.")

    old_grid = orig_entry["grid_pos"]
    modified_df = race_df.copy()

    # Reorder grid realistically so shifting a driver to P5 shifts cars between old_grid and new_grid
    new_grid_clamped = max(1, min(len(modified_df), int(new_grid)))
    for idx, row in modified_df.iterrows():
        g = int(round(float(row["grid_pos"])))
        if str(row["driver_code"]).upper() == drv_u:
            modified_df.at[idx, "grid_pos"] = float(new_grid_clamped)
        elif old_grid < new_grid_clamped and old_grid < g <= new_grid_clamped:
            modified_df.at[idx, "grid_pos"] = float(g - 1)
        elif new_grid_clamped < old_grid and new_grid_clamped <= g < old_grid:
            modified_df.at[idx, "grid_pos"] = float(g + 1)

    updated = _score_race_dataframe(bundle, modified_df)
    new_entry = next(d for d in updated if d["driver_code"] == drv_u)

    return {
        "year": year,
        "event": resolved_event,
        "driver": drv_u,
        "original_grid": old_grid,
        "new_grid": new_grid_clamped,
        "original": orig_entry,
        "updated": new_entry,
        "top10": updated[:10],
    }


def backtest_race(year: int, event_query: str) -> dict[str, Any]:
    bundle = load_or_train_model()
    _, race_df, resolved_event = _get_race_slice(year, event_query)
    scored = _score_race_dataframe(bundle, race_df)

    actual_sorted = race_df.sort_values("finish_pos").copy()
    actual_top10 = [
        {
            "actual_pos": int(round(float(r["finish_pos"]))),
            "driver_code": str(r["driver_code"]),
            "driver_name": str(r["driver_name"]),
            "team": str(r["team"]),
            "team_color": str(r.get("team_color") or get_team_color(str(r["team"]))),
            "grid_pos": int(round(float(r["grid_pos"]))),
            "points_scored": float(r["points_scored"]),
            "status": str(r.get("status", "Finished")),
        }
        for _, r in actual_sorted.head(10).iterrows()
    ]

    pred_top10_codes = {d["driver_code"] for d in scored[:10]}
    actual_top10_codes = {d["driver_code"] for d in actual_top10}
    top10_correct = len(pred_top10_codes & actual_top10_codes)

    pred_podium_codes = {d["driver_code"] for d in scored[:3]}
    actual_podium_codes = {d["driver_code"] for d in actual_top10[:3]}
    podium_correct = len(pred_podium_codes & actual_podium_codes)

    pred_winner = scored[0]["driver_code"]
    actual_winner = actual_top10[0]["driver_code"]
    winner_correct = pred_winner == actual_winner

    race_mae = float(mean_absolute_error(
        [d["actual_finish"] for d in scored],
        [d["predicted_pos"] for d in scored],
    ))

    scatter = [
        {
            "driver": d["driver_code"],
            "team": d["team"],
            "team_color": d["team_color"],
            "predicted_pos": d["predicted_pos"],
            "actual_pos": d["actual_finish"],
            "grid_pos": d["grid_pos"],
        }
        for d in scored
    ]

    winner_txt = "Winner correct" if winner_correct else f"Winner missed (Predicted {pred_winner}, Actual {actual_winner})"
    summary = f"Model got {top10_correct}/10 in Top 10 correct, {podium_correct}/3 podium correct, {winner_txt}"

    return {
        "year": year,
        "event": resolved_event,
        "score": {
            "top10_correct": top10_correct,
            "podium_correct": podium_correct,
            "winner_correct": winner_correct,
            "predicted_winner": pred_winner,
            "actual_winner": actual_winner,
            "race_mae": round(race_mae, 2),
            "summary": summary,
        },
        "predicted_top10": scored[:10],
        "actual_top10": actual_top10,
        "scatter": scatter,
    }


def get_driver_insight(driver_code: str, year: int, event_query: str) -> dict[str, Any]:
    bundle = load_or_train_model()
    df, race_df, resolved_event = _get_race_slice(year, event_query)
    scored = _score_race_dataframe(bundle, race_df)

    drv_u = driver_code.upper().strip()
    pred_entry = next((d for d in scored if d["driver_code"] == drv_u), None)
    if pred_entry is None:
        raise ValueError(f"Driver '{driver_code}' not found in {year} {resolved_event}.")

    race_row = race_df[race_df["driver_code"] == drv_u].iloc[0]
    rnd = int(race_row["round"])
    circuit_key = normalize_circuit_key(resolved_event)

    prior_df = df[
        (df["driver_code"] == drv_u)
        & ((df["year"] < year) | ((df["year"] == year) & (df["round"] < rnd)))
    ].sort_values(["year", "round"])

    last5 = [
        {
            "year": int(r["year"]),
            "round": int(r["round"]),
            "race": f"{int(r['year'])} {str(r['event_name']).replace('Grand Prix', 'GP')}",
            "finish_pos": int(round(float(r["finish_pos"]))),
            "qualifying_pos": int(round(float(r["qualifying_pos"]))),
            "points": float(r["points_scored"]),
        }
        for _, r in prior_df.tail(5).iterrows()
    ]

    track_prior = prior_df[prior_df["circuit_key"] == circuit_key].tail(5)
    track_history = [
        {
            "year": int(r["year"]),
            "event": str(r["event_name"]),
            "finish_pos": int(round(float(r["finish_pos"]))),
            "grid_pos": int(round(float(r["grid_pos"]))),
            "points": float(r["points_scored"]),
        }
        for _, r in track_prior.iterrows()
    ]

    podiums_at_track = sum(1 for h in track_history if h["finish_pos"] <= 3)
    total_at_track = len(track_history)
    short_gp = resolved_event.replace("Grand Prix", "GP")

    if total_at_track > 0:
        headline = (
            f"{drv_u} has finished on the podium in {podiums_at_track}/{total_at_track} "
            f"last {short_gp}s, so the model gives him a {pred_entry['podium_prob']}% podium chance."
        )
    else:
        headline = (
            f"{drv_u} is starting P{pred_entry['grid_pos']} with a {pred_entry['driver_avg_finish_last5']} "
            f"last-5 avg finish, giving him a {pred_entry['podium_prob']}% podium chance."
        )

    strengths = []
    if pred_entry["qualifying_pos"] <= 3:
        strengths.append(f"Front-row qualifying pace (Q P{pred_entry['qualifying_pos']})")
    if pred_entry["driver_avg_finish_last5"] <= 5.0:
        strengths.append(f"Elite recent race form (Last 5 avg P{pred_entry['driver_avg_finish_last5']})")
    if total_at_track > 0 and podiums_at_track >= 2:
        strengths.append(f"Strong circuit record ({podiums_at_track}/{total_at_track} podiums at {short_gp})")
    if float(race_row["driver_champ_points"]) >= 100:
        strengths.append(f"Championship contention ({int(float(race_row['driver_champ_points']))} pts entering round)")
    if not strengths:
        strengths.append(f"Career experience across {int(race_row['driver_experience'])} Grands Prix")

    return {
        "driver": pred_entry,
        "year": year,
        "event": resolved_event,
        "headline": headline,
        "last5_form": last5,
        "track_history": track_history,
        "track_stats": {
            "podiums": podiums_at_track,
            "starts": total_at_track,
            "best_finish": int(round(float(race_row["driver_track_best_finish"]))),
            "avg_finish": float(race_row["driver_track_avg_finish"]),
        },
        "strengths": strengths,
    }


def get_model_info() -> dict[str, Any]:
    bundle = load_or_train_model()
    return {
        "model_type": bundle["model_type"],
        "metrics": bundle["metrics"],
        "feature_importance": bundle["feature_importance"],
        "learning_curve": bundle["learning_curve"],
    }
