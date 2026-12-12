"""
Rainfall Telemetry Parser and Ingestion Module for Karnataka Flood Intelligence.
Loads and audits rainfall observation CSV datasets.
Supports both pandas and standard library csv fallback.
"""
from pathlib import Path
import re
import csv
from datetime import datetime

try:
    import pandas as pd
    HAS_PANDAS = True
except ImportError:
    pd = None
    HAS_PANDAS = False


def find_column(columns, keywords):
    normalized = {
        col: re.sub(r"[^a-z0-9]", "", str(col).lower())
        for col in columns
    }
    for kw in keywords:
        target = re.sub(r"[^a-z0-9]", "", kw.lower())
        for col, norm in normalized.items():
            if norm == target:
                return col
    for kw in keywords:
        target = re.sub(r"[^a-z0-9]", "", kw.lower())
        for col, norm in normalized.items():
            if target in norm:
                return col
    return None


def find_coordinate_column(columns, axis):
    aliases = {"latitude": {"latitude", "lat"}, "longitude": {"longitude", "lon", "lng", "long"}}
    allowed = aliases[axis]
    for col in columns:
        words = set(re.findall(r"[a-z0-9]+", str(col).lower()))
        if words & allowed:
            return col
    return None


def load_rainfall_data(path):
    """
    Load rainfall telemetry CSV and detect standard fields.
    Returns: (DataFrame_or_records, detected_columns_dict, datetime_label)
    """
    if HAS_PANDAS:
        df = pd.read_csv(path)
        if df.empty:
            return df, {}, None

        rain_col = find_column(df.columns, ["rainfall", "precipitation", "precip", "rain", "rainfall_mm"])
        station_col = find_column(df.columns, ["station", "gauge", "raingauge", "site", "location"])
        district_col = find_column(df.columns, ["district", "districtlocation", "dist"])
        lat_col = find_coordinate_column(df.columns, "latitude")
        lon_col = find_coordinate_column(df.columns, "longitude")

        dt_col = find_column(df.columns, ["datetime", "timestamp", "observationtime", "dateandtime"])
        date_col = find_column(df.columns, ["date"])
        time_col = find_column(df.columns, ["time"])

        datetime_label = None
        if dt_col is not None:
            df["_rainfall_datetime"] = pd.to_datetime(df[dt_col], format="mixed", errors="coerce")
            datetime_label = str(dt_col)
        elif date_col is not None and time_col is not None:
            source = df[date_col].astype(str).str.strip() + " " + df[time_col].astype(str).str.strip()
            df["_rainfall_datetime"] = pd.to_datetime(source, format="mixed", errors="coerce")
            datetime_label = f"{date_col} + {time_col}"
        elif date_col is not None:
            df["_rainfall_datetime"] = pd.to_datetime(df[date_col], format="mixed", errors="coerce")
            datetime_label = str(date_col)
        else:
            df["_rainfall_datetime"] = pd.NaT

        if rain_col is not None:
            df["_rainfall_mm"] = pd.to_numeric(df[rain_col], errors="coerce")
        else:
            df["_rainfall_mm"] = float("nan")

        detected_cols = {
            "rainfall": rain_col,
            "station": station_col,
            "district": district_col,
            "latitude": lat_col,
            "longitude": lon_col,
            "datetime": dt_col,
        }

        return df, detected_cols, datetime_label
    else:
        # Fallback without pandas using built-in csv
        with open(path, mode="r", encoding="utf-8") as f:
            reader = list(csv.DictReader(f))
        if not reader:
            return [], {}, None

        headers = list(reader[0].keys())
        rain_col = find_column(headers, ["rainfall", "precipitation", "precip", "rain", "rainfall_mm"])
        station_col = find_column(headers, ["station", "gauge", "raingauge", "site", "location"])
        district_col = find_column(headers, ["district", "districtlocation", "dist"])
        lat_col = find_coordinate_column(headers, "latitude")
        lon_col = find_coordinate_column(headers, "longitude")
        dt_col = find_column(headers, ["datetime", "timestamp", "observationtime", "dateandtime"])

        detected_cols = {
            "rainfall": rain_col,
            "station": station_col,
            "district": district_col,
            "latitude": lat_col,
            "longitude": lon_col,
            "datetime": dt_col,
        }
        return reader, detected_cols, dt_col


if __name__ == "__main__":
    import sys
    default_path = Path(__file__).resolve().parent.parent / "data" / "rainfall.csv"
    csv_path = Path(sys.argv[1]) if len(sys.argv) > 1 else default_path
    if csv_path.exists():
        data, cols, dt_label = load_rainfall_data(csv_path)
        print(f"Loaded {len(data)} records from {csv_path}")
        print(f"Detected columns: {cols}")
        print(f"Datetime label: {dt_label}")
        if HAS_PANDAS and "_rainfall_datetime" in data and not data["_rainfall_datetime"].isna().all():
            print(f"Earliest observation: {data['_rainfall_datetime'].min()}")
            print(f"Latest observation: {data['_rainfall_datetime'].max()}")
        elif isinstance(data, list) and data:
            dts = [r[cols['datetime']] for r in data if cols.get('datetime') and r.get(cols['datetime'])]
            if dts:
                print(f"Earliest observation: {min(dts)}")
                print(f"Latest observation: {max(dts)}")
    else:
        print(f"File not found: {csv_path}")
