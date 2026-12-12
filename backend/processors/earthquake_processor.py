"""
USGS Earthquake Data Ingestion Processor using Pandas.
Fetches live seismic events near Karnataka (14.5204 N, 75.7224 E),
calculates Haversine border distances, converts timestamps to IST,
and normalizes features for SQLite storage.
"""
import os
from datetime import datetime, timezone, timedelta
from math import radians, sin, cos, sqrt, atan2
from typing import List, Dict, Any
import json
import urllib.request

try:
    import pandas as pd
    HAS_PANDAS = True
except ImportError:
    pd = None
    HAS_PANDAS = False

IST_TZ = timezone(timedelta(hours=5, minutes=30))
USGS_BASE_URL = os.environ.get("USGS_API_BASE_URL", "https://earthquake.usgs.gov/fdsnws/event/1/").rstrip("/")
KARNATAKA_CENTROID = (14.5204, 75.7224)

KARNATAKA_BOUNDARY_POLY = [
    (18.45, 77.20), (18.05, 77.60), (17.35, 77.40), (16.20, 77.35),
    (15.30, 77.00), (13.80, 78.30), (13.15, 78.45), (12.80, 78.20),
    (12.10, 77.70), (11.60, 77.05), (11.90, 76.30), (11.95, 75.80),
    (12.50, 75.10), (13.35, 74.70), (14.40, 74.35), (14.85, 74.10),
    (15.00, 74.05), (15.80, 74.20), (16.70, 74.80), (17.10, 75.40),
    (17.60, 76.80), (18.45, 77.20),
]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
    return round(r * (2 * atan2(sqrt(a), sqrt(1 - a))), 1)


def is_inside_karnataka(lat: float, lng: float) -> bool:
    inside = False
    n = len(KARNATAKA_BOUNDARY_POLY)
    j = n - 1
    for i in range(n):
        xi, yi = KARNATAKA_BOUNDARY_POLY[i]
        xj, yj = KARNATAKA_BOUNDARY_POLY[j]
        intersect = (yi > lng) != (yj > lng) and lat < ((xj - xi) * (lng - yi)) / (yj - yi) + xi
        if intersect:
            inside = not inside
        j = i
    return inside


def distance_to_karnataka_km(lat: float, lng: float) -> tuple[float, bool]:
    if is_inside_karnataka(lat, lng):
        return 0.0, True
    min_d = min(haversine_km(lat, lng, p_lat, p_lng) for p_lat, p_lng in KARNATAKA_BOUNDARY_POLY)
    return round(min_d, 1), False


def fetch_and_process_usgs_earthquakes(radius_km: int = 750, min_magnitude: float = 1.5, days_back: int = 365) -> List[Dict[str, Any]]:
    """
    Fetches USGS GeoJSON earthquake feed and normalizes tabular records with Pandas.
    """
    start_date = (datetime.now(timezone.utc) - timedelta(days=days_back)).strftime("%Y-%m-%d")
    url = (
        f"{USGS_BASE_URL}/query?format=geojson"
        f"&latitude={KARNATAKA_CENTROID[0]}&longitude={KARNATAKA_CENTROID[1]}"
        f"&maxradiuskm={min(max(radius_km, 300), 1000)}&minmagnitude={min_magnitude}&starttime={start_date}"
    )

    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "KarnatakaDisasterIntel/1.0"})
        with urllib.request.urlopen(req, timeout=7) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return []

    features = data.get("features", [])
    rows: List[Dict[str, Any]] = []

    for feat in features:
        props = feat.get("properties") or {}
        coords = (feat.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            continue
        lng = float(coords[0])
        lat = float(coords[1])
        depth_km = round(float(coords[2] if len(coords) > 2 and coords[2] is not None else 10.0), 1)
        mag = round(float(props.get("mag") or 0.0), 1)
        epoch_ms = int(props.get("time") or 0)
        dt_utc = datetime.fromtimestamp(epoch_ms / 1000.0, tz=timezone.utc)
        dt_ist = dt_utc.astimezone(IST_TZ)

        dist_km, inside = distance_to_karnataka_km(lat, lng)
        place = str(props.get("place") or "Peninsular India")
        region = "Karnataka" if inside else (
            "Maharashtra" if "maharashtra" in place.lower() else
            "Kerala" if "kerala" in place.lower() else
            "Goa" if "goa" in place.lower() else
            "Andhra / Telangana" if "andhra" in place.lower() or "telangana" in place.lower() else
            "Tamil Nadu" if "tamil" in place.lower() else
            "Border Zone"
        )

        rows.append({
            "event_id": f"usgs-{feat.get('id') or props.get('code') or epoch_ms}",
            "magnitude": mag,
            "mag_type": str(props.get("magType") or "M").upper(),
            "place": place,
            "state_or_region": region,
            "latitude": round(lat, 3),
            "longitude": round(lng, 3),
            "depth_km": depth_km,
            "distance_km": dist_km,
            "is_inside_karnataka": inside,
            "occurred_utc": dt_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "occurred_ist": dt_ist.strftime("%d %b %Y, %H:%M:%S IST"),
            "source": "USGS",
            "status": str(props.get("status") or "reviewed").upper(),
            "url": str(props.get("url") or "https://earthquake.usgs.gov"),
        })

    if HAS_PANDAS and rows:
        df = pd.DataFrame(rows)
        df = df.drop_duplicates(subset=["event_id"])
        df = df.sort_values(by="occurred_utc", ascending=False)
        return df.to_dict(orient="records")

    return rows
