from __future__ import annotations

import os
import tempfile
import time
from pathlib import Path
from typing import Any

import fastf1
import pandas as pd
from fastf1.ergast import Ergast

from backend.features import engineer_features

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
BUNDLED_DATASET_PATH = DATA_DIR / "dataset.csv"


def _is_serverless() -> bool:
    return bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))


def _resolve_cache_dir() -> Path:
    if _is_serverless():
        p = Path(tempfile.gettempdir()) / "f1_predictor_cache"
        p.mkdir(parents=True, exist_ok=True)
        return p
    local = DATA_DIR / "cache"
    try:
        local.mkdir(parents=True, exist_ok=True)
        return local
    except OSError:
        p = Path(tempfile.gettempdir()) / "f1_predictor_cache"
        p.mkdir(parents=True, exist_ok=True)
        return p


def _writable_dataset_path() -> Path:
    if _is_serverless():
        return Path(tempfile.gettempdir()) / "f1_predictor_dataset.csv"
    return BUNDLED_DATASET_PATH


CACHE_DIR = _resolve_cache_dir()
DATASET_PATH = _writable_dataset_path()
fastf1.Cache.configure(cache_dir=str(CACHE_DIR))

# Representative ambient/track climate defaults by circuit location when full weather stream isn't cached yet
CIRCUIT_CLIMATE_DEFAULTS: dict[str, tuple[float, float, float]] = {
    "bahrain": (26.5, 31.5, 0.0),
    "saudi": (26.0, 31.0, 0.0),
    "australia": (20.5, 33.0, 0.1),
    "japan": (21.0, 32.0, 0.25),
    "china": (20.0, 30.0, 0.15),
    "miami": (28.5, 42.0, 0.15),
    "emilia": (21.5, 33.5, 0.2),
    "monaco": (22.0, 38.0, 0.15),
    "canada": (21.0, 34.0, 0.25),
    "spain": (24.5, 41.0, 0.1),
    "austria": (22.5, 38.0, 0.2),
    "styria": (21.5, 36.0, 0.25),
    "britain": (19.0, 29.0, 0.35),
    "british": (19.0, 29.0, 0.35),
    "hungary": (27.5, 45.0, 0.15),
    "belgium": (18.5, 28.0, 0.4),
    "dutch": (19.5, 30.0, 0.3),
    "italy": (25.5, 40.0, 0.1),
    "azerbaijan": (23.5, 39.0, 0.05),
    "singapore": (29.5, 34.0, 0.2),
    "united states": (26.0, 38.0, 0.1),
    "mexico": (22.0, 41.0, 0.1),
    "sao paulo": (23.0, 38.0, 0.3),
    "brazil": (23.0, 38.0, 0.3),
    "las vegas": (15.0, 19.0, 0.0),
    "qatar": (27.0, 32.0, 0.0),
    "abu dhabi": (26.5, 32.0, 0.0),
}

_TEAM_COLOR_MAP = {
    "red bull": "#3671C6",
    "ferrari": "#E80020",
    "mercedes": "#27F4D2",
    "mclaren": "#FF8000",
    "aston martin": "#229971",
    "alpine": "#FF87BC",
    "renault": "#FFF500",
    "williams": "#64C4FF",
    "haas": "#B6BABD",
    "sauber": "#52E252",
    "alfa romeo": "#C92D4B",
    "alphatauri": "#5E8FAA",
    "rb": "#6692FF",
    "toro rosso": "#469BFF",
    "racing point": "#F596C8",
    "force india": "#F596C8",
}


def get_team_color(team_name: str) -> str:
    tl = str(team_name).lower()
    for k, color in _TEAM_COLOR_MAP.items():
        if k in tl:
            return color
    return "#E10600"


def _default_weather_for_event(event_name: str) -> tuple[float, float, float]:
    ev_l = event_name.lower()
    for k, vals in CIRCUIT_CLIMATE_DEFAULTS.items():
        if k in ev_l:
            return vals
    return (23.0, 35.0, 0.1)


def _fetch_all_pages(first_resp: Any) -> tuple[list[pd.DataFrame], list[dict[str, Any]]]:
    """Paginate through an ErgastResponse safely with rate-limit backoff."""
    contents: list[pd.DataFrame] = []
    descriptions: list[dict[str, Any]] = []
    resp = first_resp
    while True:
        if resp.content:
            contents.extend(resp.content)
        if hasattr(resp, "description") and resp.description is not None and not resp.description.empty:
            descriptions.extend(resp.description.to_dict(orient="records"))
        if resp.is_complete:
            break
        time.sleep(0.55)
        fetched_next = False
        for attempt in range(4):
            try:
                resp = resp.get_next_result_page()
                fetched_next = True
                break
            except ValueError:
                return contents, descriptions
            except Exception as exc:
                if "Too Many Requests" in str(exc) or "429" in str(exc):
                    time.sleep(2.5 * (attempt + 1))
                else:
                    return contents, descriptions
        if not fetched_next:
            break
    return contents, descriptions


def _is_race_cached_in_fastf1(year: int, event_name: str) -> bool:
    year_dir = CACHE_DIR / str(year)
    if not year_dir.exists():
        return False
    slug = event_name.replace(" ", "_")
    for p in year_dir.iterdir():
        if p.is_dir() and slug.lower() in p.name.lower():
            for sub in p.iterdir():
                if sub.is_dir() and "race" in sub.name.lower():
                    if (sub / "weather_data.ff1pkl").exists() or (sub / "timing_app_data.ff1pkl").exists():
                        return True
    return False


def fetch_fastf1_race_weather_and_tires(
    year: int,
    round_or_event: int | str,
    event_name: str,
    force_fetch: bool = False,
) -> tuple[float, float, float, dict[str, str]]:
    """Load weather and Lap 1 starting compounds from FastF1 when cached or explicitly requested."""
    air_def, trk_def, rain_def = _default_weather_for_event(event_name)
    if not force_fetch and not _is_race_cached_in_fastf1(year, event_name):
        return air_def, trk_def, rain_def, {}

    try:
        sess = fastf1.get_session(year, round_or_event, "R")
        sess.load(laps=True, telemetry=False, weather=True, messages=False)

        air_t, trk_t, rain_ch = air_def, trk_def, rain_def
        if hasattr(sess, "weather_data") and sess.weather_data is not None and not sess.weather_data.empty:
            w = sess.weather_data
            if "AirTemp" in w and w["AirTemp"].notna().any():
                air_t = round(float(w["AirTemp"].mean()), 1)
            if "TrackTemp" in w and w["TrackTemp"].notna().any():
                trk_t = round(float(w["TrackTemp"].mean()), 1)
            if "Rainfall" in w:
                rain_ratio = float(w["Rainfall"].astype(bool).mean())
                rain_ch = round(max(0.0, min(1.0, 1.0 if rain_ratio > 0.05 else rain_ratio)), 2)

        compounds: dict[str, str] = {}
        if hasattr(sess, "laps") and sess.laps is not None and not sess.laps.empty:
            l1 = sess.laps[sess.laps["LapNumber"] == 1]
            for _, lap in l1.iterrows():
                drv = str(lap.get("Driver", "")).strip().upper()
                comp = str(lap.get("Compound", "")).strip().upper()
                if drv and comp and comp not in ("NAN", "NONE", ""):
                    compounds[drv] = comp

        return air_t, trk_t, rain_ch, compounds
    except Exception:
        return air_def, trk_def, rain_def, {}


def _infer_starting_compound(qualifying_pos: float, rain_chance: float) -> str:
    if rain_chance >= 0.7:
        return "INTERMEDIATE"
    if qualifying_pos <= 10:
        return "MEDIUM"
    return "MEDIUM" if qualifying_pos <= 15 else "HARD"


def _ergast_with_retry(fn: Any, *args: Any, **kwargs: Any) -> Any:
    for attempt in range(5):
        try:
            time.sleep(0.5)
            return fn(*args, **kwargs)
        except Exception as exc:
            if ("Too Many Requests" in str(exc) or "429" in str(exc)) and attempt < 4:
                time.sleep(3.0 * (attempt + 1))
            else:
                raise


def fetch_season_races(year: int) -> list[dict[str, Any]]:
    """Fetch all official race & qualifying records for a season via FastF1 Ergast."""
    ergast = Ergast(result_type="pandas")

    race_resp = _ergast_with_retry(ergast.get_race_results, season=year, limit=100)
    race_dfs, race_descs = _fetch_all_pages(race_resp)

    quali_map: dict[tuple[int, str], float] = {}
    try:
        quali_resp = _ergast_with_retry(ergast.get_qualifying_results, season=year, limit=100)
        quali_dfs, quali_descs = _fetch_all_pages(quali_resp)
        for q_df, q_desc in zip(quali_dfs, quali_descs):
            rnd = int(q_desc.get("round", 0))
            for _, qr in q_df.iterrows():
                d_id = str(qr.get("driverId", ""))
                pos = qr.get("position")
                if rnd and d_id and pd.notna(pos):
                    quali_map[(rnd, d_id)] = float(pos)
    except Exception:
        pass

    rows: list[dict[str, Any]] = []
    for r_df, r_desc in zip(race_dfs, race_descs):
        rnd = int(r_desc.get("round", 0))
        ev_name = str(r_desc.get("raceName", f"Round {rnd}"))
        country = str(r_desc.get("country", ""))
        circuit_name = str(r_desc.get("circuitName", ev_name))
        race_date = str(r_desc.get("raceDate", ""))

        # Use FastF1 weather & compounds when cached (and always force-fetch Austrian GP 2023 demo race)
        force_ff1 = (year == 2023 and "austrian" in ev_name.lower())
        air_t, trk_t, rain_ch, compounds = fetch_fastf1_race_weather_and_tires(
            year=year,
            round_or_event=rnd,
            event_name=ev_name,
            force_fetch=force_ff1,
        )

        for _, rr in r_df.iterrows():
            d_id = str(rr.get("driverId", ""))
            code = str(rr.get("driverCode", "")).strip().upper()
            if not code or code == "NAN":
                fam = str(rr.get("familyName", "UNK")).strip().upper()
                code = fam[:3]

            full_name = f"{rr.get('givenName', '')} {rr.get('familyName', '')}".strip()
            team = str(rr.get("constructorName", "Unknown"))
            nationality = str(rr.get("driverNationality", ""))

            fin_pos = float(rr["position"]) if pd.notna(rr.get("position")) else 20.0
            grid_raw = float(rr["grid"]) if pd.notna(rr.get("grid")) else 20.0
            grid_pos = 20.0 if grid_raw <= 0 else grid_raw
            q_pos = quali_map.get((rnd, d_id), grid_pos)
            pts = float(rr["points"]) if pd.notna(rr.get("points")) else 0.0
            status = str(rr.get("status", "Finished"))

            comp = compounds.get(code, _infer_starting_compound(q_pos, rain_ch))

            rows.append({
                "year": year,
                "round": rnd,
                "date": race_date,
                "event_name": ev_name,
                "circuit_name": circuit_name,
                "country": country,
                "driver_code": code,
                "driver_id": d_id,
                "driver_name": full_name,
                "team": team,
                "team_color": get_team_color(team),
                "nationality": nationality,
                "qualifying_pos": q_pos,
                "grid_pos": grid_pos,
                "finish_pos": fin_pos,
                "points_scored": pts,
                "status": status,
                "air_temp": air_t,
                "track_temp": trk_t,
                "rain_chance": rain_ch,
                "starting_compound": comp,
            })

    return rows


def build_or_load_dataset(
    years: list[int] | None = None,
    force_rebuild: bool = False,
) -> pd.DataFrame:
    """Build or load the 2018-2024 engineered F1 dataset."""
    if years is None:
        years = list(range(2018, 2025))

    if not force_rebuild:
        for candidate in (DATASET_PATH, BUNDLED_DATASET_PATH):
            if candidate.exists():
                df = pd.read_csv(candidate)
                if not df.empty:
                    return df

    all_rows: list[dict[str, Any]] = []
    for yr in years:
        try:
            yr_rows = fetch_season_races(yr)
            all_rows.extend(yr_rows)
        except Exception as exc:
            print(f"[DataLoader] Warning: failed to fetch season {yr}: {exc}")

    if not all_rows:
        raise RuntimeError("No F1 race data could be loaded from FastF1 / Ergast.")

    raw_df = pd.DataFrame(all_rows)
    featured_df = engineer_features(raw_df)
    try:
        featured_df.to_csv(DATASET_PATH, index=False)
    except OSError:
        pass
    return featured_df


def ensure_race_fastf1_enriched(df: pd.DataFrame, year: int, event_name: str) -> pd.DataFrame:
    """Enrich a specific race in dataset.csv with live FastF1 weather & Lap 1 compounds once if not yet cached."""
    # On serverless read-only environments, skip live FastF1 session downloads when dataset.csv is bundled
    if _is_serverless() or _is_race_cached_in_fastf1(year, event_name):
        return df
    mask = (df["year"] == year) & (df["event_name"].str.lower() == event_name.lower())
    if not mask.any():
        return df

    rnd = int(df.loc[mask, "round"].iloc[0])
    air_t, trk_t, rain_ch, compounds = fetch_fastf1_race_weather_and_tires(
        year=year,
        round_or_event=rnd,
        event_name=event_name,
        force_fetch=True,
    )
    if not compounds and air_t == _default_weather_for_event(event_name)[0]:
        return df

    updated = df.copy()
    updated.loc[mask, "air_temp"] = air_t
    updated.loc[mask, "track_temp"] = trk_t
    updated.loc[mask, "rain_chance"] = rain_ch

    if compounds:
        from backend.features import COMPOUND_ENCODING
        for idx, row in updated[mask].iterrows():
            drv = str(row["driver_code"]).upper()
            if drv in compounds:
                comp = compounds[drv]
                updated.at[idx, "starting_compound"] = comp.title()
                updated.at[idx, "starting_compound_code"] = COMPOUND_ENCODING.get(comp, 1)

    updated.to_csv(DATASET_PATH, index=False)
    return updated


def resolve_event_in_dataset(df: pd.DataFrame, year: int, event_query: str) -> str | None:
    """Match user query like 'Austrian GP' to the exact event_name in dataset.csv."""
    yr_df = df[df["year"] == year]
    if yr_df.empty:
        return None
    events = yr_df["event_name"].unique().tolist()
    q = event_query.strip().lower().replace(" gp", "").strip()
    for ev in events:
        if ev.lower() == event_query.strip().lower():
            return ev
    for ev in events:
        if q and q in ev.lower():
            return ev
    for ev in events:
        ev_clean = ev.lower().replace("grand prix", "").strip()
        if ev_clean and ev_clean in event_query.lower():
            return ev
    return None


def get_events_catalog(df: pd.DataFrame) -> dict[int, list[dict[str, Any]]]:
    """Return available years and Grand Prix events sorted by round."""
    catalog: dict[int, list[dict[str, Any]]] = {}
    for yr, yr_df in df.groupby("year"):
        races = (
            yr_df[["round", "event_name", "country", "track_type"]]
            .drop_duplicates()
            .sort_values("round")
        )
        catalog[int(yr)] = [
            {
                "round": int(r["round"]),
                "event": str(r["event_name"]),
                "country": str(r["country"]),
                "track_type": str(r["track_type"]),
            }
            for _, r in races.iterrows()
        ]
    return catalog
