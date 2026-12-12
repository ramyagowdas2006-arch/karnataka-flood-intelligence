"""
Reservoir & River Telemetry Processor using Pandas.
Ingests /data/rainfall.csv and /data/river_discharge.csv, computes reservoir capacity
and river warning ratios across major Karnataka river basins.
"""
from pathlib import Path
from typing import Dict, Any, List
import csv

try:
    import pandas as pd
    HAS_PANDAS = True
except ImportError:
    pd = None
    HAS_PANDAS = False

KARNATAKA_RESERVOIR_BENCHMARKS = [
    {"reservoir": "Linganamakki Dam", "river": "Sharavathi", "district": "Shivamogga / Uttara Kannada", "basin": "West Flowing", "latitude": 14.1722, "longitude": 74.8461, "capacity_tmc": 151.75, "current_tmc": 124.2, "inflow_cusecs": 28400, "outflow_cusecs": 22100},
    {"reservoir": "Supa Dam", "river": "Kali", "district": "Uttara Kannada", "basin": "West Flowing", "latitude": 15.2742, "longitude": 74.5256, "capacity_tmc": 145.33, "current_tmc": 116.8, "inflow_cusecs": 21500, "outflow_cusecs": 18200},
    {"reservoir": "Almatti Dam", "river": "Krishna", "district": "Vijayapura / Bagalkot", "basin": "Krishna", "latitude": 16.3311, "longitude": 75.8878, "capacity_tmc": 123.08, "current_tmc": 108.4, "inflow_cusecs": 92500, "outflow_cusecs": 84000},
    {"reservoir": "Tungabhadra Dam", "river": "Tungabhadra", "district": "Vijayanagara", "basin": "Tungabhadra", "latitude": 15.2636, "longitude": 76.3333, "capacity_tmc": 105.79, "current_tmc": 88.9, "inflow_cusecs": 54200, "outflow_cusecs": 46000},
    {"reservoir": "Krishna Raja Sagara (KRS)", "river": "Cauvery", "district": "Mandya / Mysuru", "basin": "Cauvery", "latitude": 12.4216, "longitude": 76.5724, "capacity_tmc": 49.45, "current_tmc": 41.8, "inflow_cusecs": 32100, "outflow_cusecs": 26500},
    {"reservoir": "Kabini Dam", "river": "Kabini", "district": "Mysuru", "basin": "Cauvery", "latitude": 11.9739, "longitude": 76.3514, "capacity_tmc": 19.52, "current_tmc": 16.9, "inflow_cusecs": 18900, "outflow_cusecs": 15400},
    {"reservoir": "Harangi Dam", "river": "Harangi", "district": "Kodagu", "basin": "Cauvery", "latitude": 12.4922, "longitude": 75.9056, "capacity_tmc": 8.50, "current_tmc": 7.6, "inflow_cusecs": 9800, "outflow_cusecs": 8200},
]


def load_csv_telemetry(project_root: Path) -> Dict[str, List[Dict[str, Any]]]:
    """
    Loads /data/rainfall.csv and /data/river_discharge.csv via Pandas.
    """
    rainfall_path = project_root / "data" / "rainfall.csv"
    river_path = project_root / "data" / "river_discharge.csv"
    if not river_path.exists():
        river_path = project_root / "data" / "river.csv"

    rainfall_rows: List[Dict[str, Any]] = []
    river_rows: List[Dict[str, Any]] = []

    if HAS_PANDAS:
        if rainfall_path.exists():
            df_rain = pd.read_csv(rainfall_path)
            df_rain["rainfall_mm"] = pd.to_numeric(df_rain["rainfall_mm"], errors="coerce")
            for _, row in df_rain.iterrows():
                rainfall_rows.append({
                    "station_name": str(row.get("station", "")),
                    "district": str(row.get("district", "")),
                    "sensor_type": "rainfall",
                    "river_name": None,
                    "latitude": float(row.get("latitude", 0.0)),
                    "longitude": float(row.get("longitude", 0.0)),
                    "rainfall_mm": None if pd.isna(row.get("rainfall_mm")) else float(row.get("rainfall_mm")),
                    "discharge_m3s": None,
                    "warning_level_m3s": None,
                    "danger_level_m3s": None,
                    "reservoir_storage_pct": None,
                    "recorded_at": str(row.get("datetime", "")),
                    "source_file": "data/rainfall.csv",
                })
        if river_path.exists():
            df_riv = pd.read_csv(river_path)
            for col in ("discharge", "warning_level", "danger_level"):
                if col in df_riv.columns:
                    df_riv[col] = pd.to_numeric(df_riv[col], errors="coerce")
            for _, row in df_riv.iterrows():
                river_rows.append({
                    "station_name": str(row.get("station", "")),
                    "district": str(row.get("district", "")),
                    "sensor_type": "river",
                    "river_name": str(row.get("river", "")),
                    "latitude": float(row.get("latitude", 0.0)),
                    "longitude": float(row.get("longitude", 0.0)),
                    "rainfall_mm": None,
                    "discharge_m3s": None if pd.isna(row.get("discharge")) else float(row.get("discharge")),
                    "warning_level_m3s": None if pd.isna(row.get("warning_level")) else float(row.get("warning_level")),
                    "danger_level_m3s": None if pd.isna(row.get("danger_level")) else float(row.get("danger_level")),
                    "reservoir_storage_pct": None,
                    "recorded_at": str(row.get("datetime", "")),
                    "source_file": f"data/{river_path.name}",
                })
    else:
        if rainfall_path.exists():
            with open(rainfall_path, "r", encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    val = row.get("rainfall_mm", "").strip()
                    rainfall_rows.append({
                        "station_name": row.get("station", ""),
                        "district": row.get("district", ""),
                        "sensor_type": "rainfall",
                        "river_name": None,
                        "latitude": float(row.get("latitude", 0.0) or 0.0),
                        "longitude": float(row.get("longitude", 0.0) or 0.0),
                        "rainfall_mm": float(val) if val else None,
                        "discharge_m3s": None,
                        "warning_level_m3s": None,
                        "danger_level_m3s": None,
                        "reservoir_storage_pct": None,
                        "recorded_at": row.get("datetime", ""),
                        "source_file": "data/rainfall.csv",
                    })
        if river_path.exists():
            with open(river_path, "r", encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    d_val = row.get("discharge", "").strip()
                    w_val = row.get("warning_level", "").strip()
                    dg_val = row.get("danger_level", "").strip()
                    river_rows.append({
                        "station_name": row.get("station", ""),
                        "district": row.get("district", ""),
                        "sensor_type": "river",
                        "river_name": row.get("river", ""),
                        "latitude": float(row.get("latitude", 0.0) or 0.0),
                        "longitude": float(row.get("longitude", 0.0) or 0.0),
                        "rainfall_mm": None,
                        "discharge_m3s": float(d_val) if d_val else None,
                        "warning_level_m3s": float(w_val) if w_val else None,
                        "danger_level_m3s": float(dg_val) if dg_val else None,
                        "reservoir_storage_pct": None,
                        "recorded_at": row.get("datetime", ""),
                        "source_file": f"data/{river_path.name}",
                    })

    return {"rainfall": rainfall_rows, "river": river_rows}


def compute_reservoir_summary() -> List[Dict[str, Any]]:
    """
    Uses Pandas to compute storage utilization percentage and net inflow/outflow balance
    across Karnataka's key reservoirs.
    """
    if HAS_PANDAS:
        df = pd.DataFrame(KARNATAKA_RESERVOIR_BENCHMARKS)
        df["storage_pct"] = ((df["current_tmc"] / df["capacity_tmc"]) * 100.0).round(1)
        df["net_inflow_cusecs"] = df["inflow_cusecs"] - df["outflow_cusecs"]
        df["status"] = df["storage_pct"].apply(
            lambda p: "HIGH_STORAGE" if p >= 85.0 else ("MODERATE_STORAGE" if p >= 65.0 else "NORMAL")
        )
        return df.to_dict(orient="records")

    out = []
    for item in KARNATAKA_RESERVOIR_BENCHMARKS:
        pct = round((item["current_tmc"] / item["capacity_tmc"]) * 100.0, 1)
        status = "HIGH_STORAGE" if pct >= 85.0 else ("MODERATE_STORAGE" if pct >= 65.0 else "NORMAL")
        out.append({
            **item,
            "storage_pct": pct,
            "net_inflow_cusecs": item["inflow_cusecs"] - item["outflow_cusecs"],
            "status": status,
        })
    return out
