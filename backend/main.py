"""
Karnataka Flood & Seismic Intelligence - FastAPI Backend Server.
Run locally with: uvicorn backend.main:app --reload --port 8000
"""
from datetime import datetime, timezone, timedelta
from pathlib import Path
import sys
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .database import Base, engine, get_db, SessionLocal, PROJECT_ROOT
from .models import User, SensorTelemetry, WeatherObservation, EarthquakeRecord, RiskLog
from .schemas import (
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
    RiskLogCreate,
    SyncResponse,
)
from .auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    ACCESS_TOKEN_EXPIRE_MINUTES,
)
from .processors.weather_processor import fetch_and_process_weather
from .processors.reservoir_processor import load_csv_telemetry, compute_reservoir_summary
from .processors.earthquake_processor import fetch_and_process_usgs_earthquakes

# Ensure src/risk_engine.py is importable without altering it
SRC_DIR = PROJECT_ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from risk_engine import calculate_risk  # noqa: E402

IST_TZ = timezone(timedelta(hours=5, minutes=30))

app = FastAPI(
    title="Karnataka Flood & Seismic Intelligence API",
    description="Modular FastAPI + SQLAlchemy + SQLite backend with JWT auth and Pandas telemetry processors.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def seed_initial_database(db: Session):
    # Seed default operator accounts if empty
    if db.query(User).count() == 0:
        default_users = [
            User(
                email="operator@karnataka-disaster.gov.in",
                full_name="R. Kulkarni",
                hashed_password=hash_password("CoastalFlood@2026"),
                role="Monitoring operator",
                agency="Coastal Emergency Operations Centre (EOC)",
            ),
            User(
                email="director@karnataka-disaster.gov.in",
                full_name="Dr. S. Nayak",
                hashed_password=hash_password("CoastalFlood@2026"),
                role="Administrator",
                agency="Karnataka State Disaster Management Authority",
            ),
            User(
                email="district.observer@karnataka.gov.in",
                full_name="A. Rao",
                hashed_password=hash_password("CoastalFlood@2026"),
                role="Viewer",
                agency="District Commissioner Office - Udupi",
            ),
        ]
        db.add_all(default_users)
        db.commit()

    # Seed telemetry from /data/*.csv if empty
    if db.query(SensorTelemetry).count() == 0:
        telemetry = load_csv_telemetry(PROJECT_ROOT)
        for row in telemetry["rainfall"] + telemetry["river"]:
            db.add(SensorTelemetry(**row))
        db.commit()

    # Seed baseline hydrological risk logs if empty
    if db.query(RiskLog).count() == 0:
        seed_samples = [
            ("Karwar", "Uttara Kannada", 28.4, 58.0, 128.5, 920.0, 810.0, "Baseline coastal catchment screening"),
            ("Bantwal", "Dakshina Kannada", 22.0, 49.5, 118.0, 1420.0, 1310.0, "Netravati basin monitoring log"),
            ("Udupi", "Udupi", 12.6, 28.0, 62.0, 410.0, 395.0, "Swarna river routine observation"),
        ]
        for stn, dist, r1, r6, r24, disch, prev_d, note in seed_samples:
            res = calculate_risk(r1, r6, r24, disch, prev_d, True)
            db.add(
                RiskLog(
                    station_name=stn,
                    district=dist,
                    risk_level=res["risk_level"],
                    risk_score=res["risk_score"],
                    rainfall_1h_mm=r1,
                    rainfall_6h_mm=r6,
                    rainfall_24h_mm=r24,
                    discharge_m3s=disch,
                    evaluated_by="risk_engine.py (Startup Seed)",
                    notes=note,
                )
            )
        db.commit()


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_database(db)
    finally:
        db.close()


@app.get("/api/health")
def health_check(db: Session = Depends(get_db)):
    return {
        "status": "ok",
        "engine": "FastAPI + SQLAlchemy + SQLite",
        "database": "backend/disaster_intelligence.db",
        "counts": {
            "users": db.query(User).count(),
            "telemetry_records": db.query(SensorTelemetry).count(),
            "weather_observations": db.query(WeatherObservation).count(),
            "earthquake_records": db.query(EarthquakeRecord).count(),
            "risk_logs": db.query(RiskLog).count(),
        },
        "timestamp_ist": datetime.now(IST_TZ).strftime("%d %b %Y, %H:%M:%S IST"),
    }


@app.post("/api/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    token = create_access_token({"sub": user.email, "role": user.role, "uid": user.id})
    return TokenResponse(
        access_token=token,
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            agency=user.agency,
        ),
    )


@app.post("/api/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.strip().lower()
    if db.query(User).filter(User.email == clean_email).first():
        raise HTTPException(status_code=409, detail="Email is already registered")

    user = User(
        email=clean_email,
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        agency=payload.agency,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": user.email, "role": user.role, "uid": user.id})
    return TokenResponse(
        access_token=token,
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            agency=user.agency,
        ),
    )


@app.get("/api/auth/me", response_model=UserResponse)
def auth_me(current_user: User = Depends(get_current_user)):
    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        agency=current_user.agency,
    )


@app.get("/api/telemetry/rainfall")
def get_rainfall_telemetry(district: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(SensorTelemetry).filter(SensorTelemetry.sensor_type == "rainfall")
    if district and district not in ("All districts", "Coastal Karnataka"):
        q = q.filter(SensorTelemetry.district.ilike(f"%{district}%"))
    rows = q.all()
    return {
        "count": len(rows),
        "records": [
            {
                "id": r.id,
                "station_name": r.station_name,
                "district": r.district,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "rainfall_mm": r.rainfall_mm,
                "recorded_at": r.recorded_at,
                "source_file": r.source_file,
            }
            for r in rows
        ],
    }


@app.get("/api/telemetry/rivers")
def get_river_telemetry(district: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(SensorTelemetry).filter(SensorTelemetry.sensor_type == "river")
    if district and district not in ("All districts", "Coastal Karnataka"):
        q = q.filter(SensorTelemetry.district.ilike(f"%{district}%"))
    rows = q.all()
    return {
        "count": len(rows),
        "records": [
            {
                "id": r.id,
                "station_name": r.station_name,
                "district": r.district,
                "river_name": r.river_name,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "discharge_m3s": r.discharge_m3s,
                "warning_level_m3s": r.warning_level_m3s,
                "danger_level_m3s": r.danger_level_m3s,
                "recorded_at": r.recorded_at,
                "source_file": r.source_file,
            }
            for r in rows
        ],
    }


@app.get("/api/reservoirs/summary")
def get_reservoir_summary():
    summary = compute_reservoir_summary()
    return {
        "count": len(summary),
        "reservoirs": summary,
        "timestamp_ist": datetime.now(IST_TZ).strftime("%d %b %Y, %H:%M:%S IST"),
    }


@app.get("/api/weather/live")
def get_weather_observations(db: Session = Depends(get_db)):
    rows = db.query(WeatherObservation).order_by(WeatherObservation.id.desc()).limit(12).all()
    if not rows:
        fresh = fetch_and_process_weather()
        for item in fresh:
            db.add(WeatherObservation(**item))
        db.commit()
        rows = db.query(WeatherObservation).order_by(WeatherObservation.id.desc()).limit(12).all()
    return {
        "count": len(rows),
        "observations": [
            {
                "id": r.id,
                "district": r.district,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "temperature_c": r.temperature_c,
                "precipitation_mm": r.precipitation_mm,
                "rain_24h_forecast_mm": r.rain_24h_forecast_mm,
                "wind_speed_kmh": r.wind_speed_kmh,
                "humidity_pct": r.humidity_pct,
                "observed_at": r.observed_at,
                "provider": r.provider,
            }
            for r in rows
        ],
    }


@app.post("/api/weather/sync", response_model=SyncResponse)
def sync_weather(db: Session = Depends(get_db)):
    fresh = fetch_and_process_weather()
    if fresh:
        db.query(WeatherObservation).delete()
        for item in fresh:
            db.add(WeatherObservation(**item))
        db.commit()
    return SyncResponse(
        status="LIVE_SYNCED" if fresh else "UNAVAILABLE",
        synced_count=len(fresh),
        message=f"Processed {len(fresh)} Karnataka hub forecasts from Open-Meteo API.",
        timestamp_ist=datetime.now(IST_TZ).strftime("%d %b %Y, %H:%M:%S IST"),
        records=fresh,
    )


@app.get("/api/earthquakes/recent")
def get_earthquakes(db: Session = Depends(get_db)):
    rows = db.query(EarthquakeRecord).order_by(EarthquakeRecord.occurred_utc.desc()).limit(50).all()
    return {
        "count": len(rows),
        "records": [
            {
                "id": r.id,
                "event_id": r.event_id,
                "magnitude": r.magnitude,
                "mag_type": r.mag_type,
                "place": r.place,
                "state_or_region": r.state_or_region,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "depth_km": r.depth_km,
                "distance_km": r.distance_km,
                "is_inside_karnataka": r.is_inside_karnataka,
                "occurred_utc": r.occurred_utc,
                "occurred_ist": r.occurred_ist,
                "source": r.source,
                "status": r.status,
                "url": r.url,
            }
            for r in rows
        ],
    }


@app.post("/api/earthquakes/sync", response_model=SyncResponse)
def sync_earthquakes(radius_km: int = 750, min_magnitude: float = 1.5, db: Session = Depends(get_db)):
    fresh = fetch_and_process_usgs_earthquakes(radius_km=radius_km, min_magnitude=min_magnitude)
    inserted = 0
    for item in fresh:
        exists = db.query(EarthquakeRecord).filter(EarthquakeRecord.event_id == item["event_id"]).first()
        if not exists:
            db.add(EarthquakeRecord(**item))
            inserted += 1
    db.commit()
    return SyncResponse(
        status="LIVE_SYNCED",
        synced_count=inserted,
        message=f"Queried USGS GeoJSON API; {len(fresh)} events evaluated, {inserted} new records persisted to SQLite.",
        timestamp_ist=datetime.now(IST_TZ).strftime("%d %b %Y, %H:%M:%S IST"),
        records=fresh,
    )


@app.get("/api/risk-logs")
def list_risk_logs(db: Session = Depends(get_db)):
    rows = db.query(RiskLog).order_by(RiskLog.id.desc()).limit(50).all()
    return {
        "count": len(rows),
        "logs": [
            {
                "id": r.id,
                "station_name": r.station_name,
                "district": r.district,
                "risk_level": r.risk_level,
                "risk_score": r.risk_score,
                "rainfall_1h_mm": r.rainfall_1h_mm,
                "rainfall_6h_mm": r.rainfall_6h_mm,
                "rainfall_24h_mm": r.rainfall_24h_mm,
                "discharge_m3s": r.discharge_m3s,
                "evaluated_by": r.evaluated_by,
                "notes": r.notes,
                "created_at": r.created_at.strftime("%Y-%m-%d %H:%M:%S UTC") if r.created_at else "",
            }
            for r in rows
        ],
    }


@app.post("/api/risk-logs", status_code=status.HTTP_201_CREATED)
def create_risk_log(
    payload: RiskLogCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assessment = calculate_risk(
        rainfall_1h_mm=payload.rainfall_1h_mm,
        rainfall_6h_mm=payload.rainfall_6h_mm,
        rainfall_24h_mm=payload.rainfall_24h_mm,
        river_discharge=payload.discharge_m3s,
        previous_river_discharge=payload.previous_discharge_m3s,
        river_data_available=payload.discharge_m3s is not None,
    )
    row = RiskLog(
        station_name=payload.station_name,
        district=payload.district,
        risk_level=assessment["risk_level"],
        risk_score=assessment["risk_score"],
        rainfall_1h_mm=payload.rainfall_1h_mm,
        rainfall_6h_mm=payload.rainfall_6h_mm,
        rainfall_24h_mm=payload.rainfall_24h_mm,
        discharge_m3s=payload.discharge_m3s,
        evaluated_by=f"{current_user.full_name} ({current_user.role})",
        notes=payload.notes or "Hydrological screening log recorded via API",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "station_name": row.station_name,
        "district": row.district,
        "risk_level": row.risk_level,
        "risk_score": row.risk_score,
        "rainfall_1h_mm": row.rainfall_1h_mm,
        "rainfall_6h_mm": row.rainfall_6h_mm,
        "rainfall_24h_mm": row.rainfall_24h_mm,
        "discharge_m3s": row.discharge_m3s,
        "evaluated_by": row.evaluated_by,
        "notes": row.notes,
        "created_at": row.created_at.strftime("%Y-%m-%d %H:%M:%S UTC") if row.created_at else "",
    }
