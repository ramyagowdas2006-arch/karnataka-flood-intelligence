"""
Open-Meteo Weather Data Processor using Pandas.
Fetches live meteorological conditions and 24-hour forecast precipitation
across Karnataka coastal and catchment monitoring hubs concurrently.
"""
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any, Optional
import json
import urllib.request

try:
    import pandas as pd
    HAS_PANDAS = True
except ImportError:
    pd = None
    HAS_PANDAS = False

IST_TZ = timezone(timedelta(hours=5, minutes=30))
OPEN_METEO_BASE_URL = os.environ.get("OPEN_METEO_API_URL", "https://api.open-meteo.com/v1/").rstrip("/")

KARNATAKA_WEATHER_HUBS = [
    {"district": "Uttara Kannada (Karwar)", "latitude": 14.8136, "longitude": 74.1297},
    {"district": "Udupi", "latitude": 13.3409, "longitude": 74.7421},
    {"district": "Dakshina Kannada (Mangaluru)", "latitude": 12.9141, "longitude": 74.8560},
    {"district": "Kodagu (Madikeri)", "latitude": 12.4244, "longitude": 75.7382},
    {"district": "Belagavi", "latitude": 15.8497, "longitude": 74.4977},
    {"district": "Bengaluru Urban", "latitude": 12.9716, "longitude": 77.5946},
]


def _fetch_single_hub(hub: Dict[str, Any], now_ist: str) -> Optional[Dict[str, Any]]:
    url = (
        f"{OPEN_METEO_BASE_URL}/forecast"
        f"?latitude={hub['latitude']}&longitude={hub['longitude']}"
        f"&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m,surface_pressure"
        f"&hourly=precipitation&forecast_days=1&timezone=Asia%2FKolkata"
    )
    try:
        req = urllib.request.Request(
            url,
            headers={"Accept": "application/json", "User-Agent": "KarnatakaDisasterIntel/1.0"},
        )
        with urllib.request.urlopen(req, timeout=6) as resp:
            payload = json.loads(resp.read().decode("utf-8"))

        current = payload.get("current", {})
        hourly_precip = payload.get("hourly", {}).get("precipitation", [])

        if HAS_PANDAS and hourly_precip:
            series = pd.Series(pd.to_numeric(hourly_precip, errors="coerce")).fillna(0.0)
            rain_24h_total = round(float(series.iloc[:24].sum()), 2)
        else:
            rain_24h_total = round(sum(float(v or 0.0) for v in hourly_precip[:24]), 2)

        return {
            "district": hub["district"],
            "latitude": hub["latitude"],
            "longitude": hub["longitude"],
            "temperature_c": current.get("temperature_2m"),
            "precipitation_mm": current.get("precipitation", 0.0),
            "rain_24h_forecast_mm": rain_24h_total,
            "wind_speed_kmh": current.get("wind_speed_10m"),
            "wind_direction_deg": current.get("wind_direction_10m"),
            "pressure_hpa": current.get("surface_pressure"),
            "humidity_pct": current.get("relative_humidity_2m"),
            "observed_at": now_ist,
            "provider": "Open-Meteo API",
        }
    except Exception:
        return None


def fetch_and_process_weather() -> List[Dict[str, Any]]:
    """
    Queries Open-Meteo API concurrently for all Karnataka hubs and processes 24h rainfall via Pandas.
    """
    now_ist = datetime.now(IST_TZ).strftime("%Y-%m-%d %H:%M:%S IST")
    with ThreadPoolExecutor(max_workers=len(KARNATAKA_WEATHER_HUBS)) as pool:
        results = list(pool.map(lambda h: _fetch_single_hub(h, now_ist), KARNATAKA_WEATHER_HUBS))

    records: List[Dict[str, Any]] = [r for r in results if r is not None]

    if HAS_PANDAS and records:
        df = pd.DataFrame(records)
        df["rain_24h_forecast_mm"] = pd.to_numeric(df["rain_24h_forecast_mm"], errors="coerce").fillna(0.0)
        df = df.sort_values(by="rain_24h_forecast_mm", ascending=False)
        return df.to_dict(orient="records")

    records.sort(key=lambda r: float(r.get("rain_24h_forecast_mm") or 0.0), reverse=True)
    return records
