from __future__ import annotations

from collections import defaultdict
from typing import Any

import numpy as np
import pandas as pd

TRACK_TYPE_MAP: dict[str, str] = {
    "bahrain": "Low Downforce",
    "sakhir": "Low Downforce",
    "saudi arabian": "Street",
    "jeddah": "Street",
    "australian": "Street",
    "melbourne": "Street",
    "japanese": "High Speed",
    "suzuka": "High Speed",
    "chinese": "High Downforce",
    "shanghai": "High Downforce",
    "miami": "Street",
    "emilia romagna": "High Downforce",
    "imola": "High Downforce",
    "monaco": "Street",
    "canadian": "Low Downforce",
    "montreal": "Low Downforce",
    "spanish": "High Downforce",
    "barcelona": "High Downforce",
    "austrian": "High Speed",
    "styrian": "High Speed",
    "spielberg": "High Speed",
    "british": "High Speed",
    "silverstone": "High Speed",
    "70th anniversary": "High Speed",
    "hungarian": "High Downforce",
    "hungaroring": "High Downforce",
    "belgian": "High Speed",
    "spa": "High Speed",
    "dutch": "High Downforce",
    "zandvoort": "High Downforce",
    "italian": "High Speed",
    "monza": "High Speed",
    "tuscan": "High Speed",
    "azerbaijan": "Street",
    "baku": "Street",
    "singapore": "Street",
    "united states": "High Downforce",
    "austin": "High Downforce",
    "mexico": "Low Downforce",
    "sao paulo": "High Downforce",
    "são paulo": "High Downforce",
    "brazilian": "High Downforce",
    "las vegas": "Street",
    "qatar": "High Speed",
    "abu dhabi": "High Downforce",
    "french": "Low Downforce",
    "russian": "Low Downforce",
    "turkish": "High Speed",
    "portuguese": "High Downforce",
    "eifel": "High Downforce",
    "german": "High Downforce",
}

TRACK_TYPE_ENCODING: dict[str, int] = {
    "High Speed": 0,
    "Street": 1,
    "High Downforce": 2,
    "Low Downforce": 3,
}

COMPOUND_ENCODING: dict[str, int] = {
    "SOFT": 0,
    "MEDIUM": 1,
    "HARD": 2,
    "INTERMEDIATE": 3,
    "WET": 4,
    "UNKNOWN": 1,
}

PRE_2018_STARTS: dict[str, int] = {
    "RAI": 271, "ALO": 291, "HAM": 208, "VET": 198, "MAS": 269,
    "GRO": 122, "PER": 135, "RIC": 129, "HUL": 135, "BOT": 97,
    "MAG": 60, "VER": 60, "SAI": 60, "ERI": 76, "OCO": 29,
    "VAN": 21, "STR": 20, "GAS": 5, "HAR": 4, "KVY": 72, "KUB": 76,
    "ALB": 0, "NOR": 0, "RUS": 0, "LEC": 0, "PIA": 0,
}

NATIONALITY_TO_COUNTRIES: dict[str, set[str]] = {
    "british": {"great britain", "uk", "united kingdom"},
    "dutch": {"netherlands"},
    "monegasque": {"monaco"},
    "spanish": {"spain"},
    "mexican": {"mexico"},
    "australian": {"australia"},
    "canadian": {"canada"},
    "french": {"france"},
    "german": {"germany"},
    "italian": {"italy"},
    "japanese": {"japan"},
    "chinese": {"china"},
    "american": {"united states", "usa"},
    "brazilian": {"brazil"},
    "finnish": {"finland"},
    "danish": {"denmark"},
    "thai": {"thailand"},
    "austrian": {"austria"},
    "belgian": {"belgium"},
    "russian": {"russia"},
    "polish": {"poland"},
    "swiss": {"switzerland"},
    "new zealander": {"new zealand"},
    "argentine": {"argentina"},
}

FEATURE_COLUMNS: list[str] = [
    "qualifying_pos",
    "grid_pos",
    "driver_champ_points",
    "constructor_points",
    "driver_avg_finish_last5",
    "driver_avg_quali_last5",
    "driver_track_best_finish",
    "driver_track_avg_finish",
    "team_track_avg_finish",
    "track_type_code",
    "air_temp",
    "track_temp",
    "rain_chance",
    "starting_compound_code",
    "driver_experience",
    "is_home_race",
]

FEATURE_LABELS: dict[str, str] = {
    "qualifying_pos": "Qualifying Position",
    "grid_pos": "Starting Grid Position",
    "driver_champ_points": "Driver Championship Points",
    "constructor_points": "Constructor Points",
    "driver_avg_finish_last5": "Driver Avg Finish (Last 5)",
    "driver_avg_quali_last5": "Driver Avg Qualifying (Last 5)",
    "driver_track_best_finish": "Driver Best Finish at Track",
    "driver_track_avg_finish": "Driver Avg Finish at Track",
    "team_track_avg_finish": "Team Avg Finish at Track",
    "track_type_code": "Track Type",
    "air_temp": "Air Temperature",
    "track_temp": "Track Temperature",
    "rain_chance": "Rain Chance",
    "starting_compound_code": "Starting Tire Compound",
    "driver_experience": "Driver Experience (Races)",
    "is_home_race": "Home Race",
}


def classify_track_type(event_name: str) -> str:
    ev_lower = str(event_name).lower()
    for key, ttype in TRACK_TYPE_MAP.items():
        if key in ev_lower:
            return ttype
    return "High Downforce"


def normalize_circuit_key(event_name: str) -> str:
    """Group renamed circuits together (e.g. Styrian GP -> Austrian GP at Red Bull Ring)."""
    ev = str(event_name).lower()
    if "styrian" in ev or "austrian" in ev:
        return "red_bull_ring"
    if "70th anniversary" in ev or "british" in ev:
        return "silverstone"
    if "sakhir" in ev or "bahrain" in ev:
        return "bahrain"
    if "emilia romagna" in ev or "imola" in ev:
        return "imola"
    if "são paulo" in ev or "sao paulo" in ev or "brazilian" in ev:
        return "interlagos"
    if "mexico" in ev:
        return "mexico"
    return ev.replace("grand prix", "").strip()


def compute_is_home_race(nationality: str, country: str) -> int:
    nat_l = str(nationality).strip().lower()
    cnt_l = str(country).strip().lower()
    if not nat_l or not cnt_l:
        return 0
    countries = NATIONALITY_TO_COUNTRIES.get(nat_l, set())
    return 1 if any(c in cnt_l for c in countries) else 0


def engineer_features(raw_df: pd.DataFrame) -> pd.DataFrame:
    """Compute strictly pre-race features for every driver-race row in chronological order."""
    df = raw_df.sort_values(["year", "round", "qualifying_pos", "grid_pos"]).reset_index(drop=True).copy()

    driver_season_pts: dict[tuple[int, str], float] = defaultdict(float)
    team_season_pts: dict[tuple[int, str], float] = defaultdict(float)
    driver_finish_hist: dict[str, list[float]] = defaultdict(list)
    driver_quali_hist: dict[str, list[float]] = defaultdict(list)
    driver_track_hist: dict[tuple[str, str], list[float]] = defaultdict(list)
    team_track_hist: dict[tuple[str, str], list[float]] = defaultdict(list)
    driver_race_count: dict[str, int] = defaultdict(int)

    engineered_rows: list[dict[str, Any]] = []

    for (year, rnd), race_df in df.groupby(["year", "round"], sort=False):
        year_i = int(year)
        for _, row in race_df.iterrows():
            drv = str(row["driver_code"])
            team = str(row["team"])
            ev_name = str(row["event_name"])
            circuit_key = normalize_circuit_key(ev_name)
            q_pos = float(row["qualifying_pos"]) if pd.notna(row["qualifying_pos"]) else 15.0
            g_pos = float(row["grid_pos"]) if pd.notna(row["grid_pos"]) else q_pos
            if g_pos <= 0:
                g_pos = 20.0

            d_pts = driver_season_pts[(year_i, drv)]
            c_pts = team_season_pts[(year_i, team)]

            prev_finishes = driver_finish_hist[drv][-5:]
            avg_fin_5 = float(np.mean(prev_finishes)) if prev_finishes else min(20.0, max(1.0, q_pos))

            prev_qualis = driver_quali_hist[drv][-5:]
            avg_quali_5 = float(np.mean(prev_qualis)) if prev_qualis else q_pos

            trk_finishes = driver_track_hist[(drv, circuit_key)]
            trk_best = float(np.min(trk_finishes)) if trk_finishes else avg_fin_5
            trk_avg = float(np.mean(trk_finishes)) if trk_finishes else avg_fin_5

            tm_trk_finishes = team_track_hist[(team, circuit_key)]
            tm_trk_avg = float(np.mean(tm_trk_finishes)) if tm_trk_finishes else 10.5

            track_type = classify_track_type(ev_name)
            track_type_code = TRACK_TYPE_ENCODING.get(track_type, 2)

            comp = str(row.get("starting_compound", "MEDIUM")).upper().strip()
            if comp not in COMPOUND_ENCODING:
                comp = "MEDIUM"
            comp_code = COMPOUND_ENCODING[comp]

            exp = PRE_2018_STARTS.get(drv, 0) + driver_race_count[drv]
            home = compute_is_home_race(row.get("nationality", ""), row.get("country", ""))

            out = row.to_dict()
            out.update({
                "circuit_key": circuit_key,
                "qualifying_pos": q_pos,
                "grid_pos": g_pos,
                "driver_champ_points": round(d_pts, 1),
                "constructor_points": round(c_pts, 1),
                "driver_avg_finish_last5": round(avg_fin_5, 2),
                "driver_avg_quali_last5": round(avg_quali_5, 2),
                "driver_track_best_finish": round(trk_best, 2),
                "driver_track_avg_finish": round(trk_avg, 2),
                "team_track_avg_finish": round(tm_trk_avg, 2),
                "track_type": track_type,
                "track_type_code": track_type_code,
                "starting_compound": comp.title(),
                "starting_compound_code": comp_code,
                "driver_experience": exp,
                "is_home_race": home,
            })
            engineered_rows.append(out)

        for _, row in race_df.iterrows():
            drv = str(row["driver_code"])
            team = str(row["team"])
            circuit_key = normalize_circuit_key(str(row["event_name"]))
            fin = float(row["finish_pos"]) if pd.notna(row["finish_pos"]) else 18.0
            q_pos = float(row["qualifying_pos"]) if pd.notna(row["qualifying_pos"]) else 15.0
            pts = float(row["points_scored"]) if pd.notna(row["points_scored"]) else 0.0

            driver_season_pts[(year_i, drv)] += pts
            team_season_pts[(year_i, team)] += pts
            driver_finish_hist[drv].append(fin)
            driver_quali_hist[drv].append(q_pos)
            driver_track_hist[(drv, circuit_key)].append(fin)
            team_track_hist[(team, circuit_key)].append(fin)
            driver_race_count[drv] += 1

    return pd.DataFrame(engineered_rows)
