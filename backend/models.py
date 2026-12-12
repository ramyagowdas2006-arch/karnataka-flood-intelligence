"""
SQLAlchemy ORM Models for Karnataka Disaster Intelligence Platform.
Stores authenticated users, processed rainfall/river/reservoir telemetry,
Open-Meteo weather observations, USGS earthquake records, and hydrological risk logs.
"""
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, Float, String, Boolean, DateTime, Text
from .database import Base


def utc_now():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(150), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(60), default="Monitoring operator", nullable=False)
    agency = Column(String(255), default="Karnataka State Disaster Management Authority")
    assigned_district = Column(String(100), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class SensorTelemetry(Base):
    __tablename__ = "sensor_telemetry"

    id = Column(Integer, primary_key=True, index=True)
    station_name = Column(String(120), index=True, nullable=False)
    district = Column(String(100), index=True, nullable=False)
    sensor_type = Column(String(40), index=True, nullable=False)  # 'rainfall' | 'river' | 'reservoir'
    river_name = Column(String(100), nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    rainfall_mm = Column(Float, nullable=True)
    discharge_m3s = Column(Float, nullable=True)
    warning_level_m3s = Column(Float, nullable=True)
    danger_level_m3s = Column(Float, nullable=True)
    reservoir_storage_pct = Column(Float, nullable=True)
    recorded_at = Column(String(64), nullable=False)
    source_file = Column(String(120), default="data/rainfall.csv")


class WeatherObservation(Base):
    __tablename__ = "weather_observations"

    id = Column(Integer, primary_key=True, index=True)
    district = Column(String(100), index=True, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    temperature_c = Column(Float, nullable=True)
    precipitation_mm = Column(Float, nullable=True)
    rain_24h_forecast_mm = Column(Float, nullable=True)
    wind_speed_kmh = Column(Float, nullable=True)
    humidity_pct = Column(Float, nullable=True)
    observed_at = Column(String(64), nullable=False)
    provider = Column(String(80), default="Open-Meteo API")


class EarthquakeRecord(Base):
    __tablename__ = "earthquake_records"

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(String(100), unique=True, index=True, nullable=False)
    magnitude = Column(Float, nullable=False)
    mag_type = Column(String(20), default="ML")
    place = Column(String(255), nullable=False)
    state_or_region = Column(String(100), default="Regional")
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    depth_km = Column(Float, default=10.0)
    distance_km = Column(Float, default=0.0)
    is_inside_karnataka = Column(Boolean, default=False)
    occurred_utc = Column(String(64), nullable=False)
    occurred_ist = Column(String(64), nullable=False)
    source = Column(String(40), default="USGS")
    status = Column(String(40), default="REVIEWED")
    url = Column(Text, nullable=True)
    ingested_at = Column(DateTime, default=utc_now, nullable=False)


class RiskLog(Base):
    __tablename__ = "risk_logs"

    id = Column(Integer, primary_key=True, index=True)
    station_name = Column(String(120), index=True, nullable=False)
    district = Column(String(100), index=True, nullable=False)
    risk_level = Column(String(30), nullable=False)  # LOW | MODERATE | HIGH | UNAVAILABLE
    risk_score = Column(Float, nullable=True)
    rainfall_1h_mm = Column(Float, nullable=True)
    rainfall_6h_mm = Column(Float, nullable=True)
    rainfall_24h_mm = Column(Float, nullable=True)
    discharge_m3s = Column(Float, nullable=True)
    evaluated_by = Column(String(150), default="System Engine")
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class AlertRecord(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    alert_code = Column(String(64), unique=True, index=True, nullable=False)
    category = Column(String(40), index=True, nullable=False)  # Flood | Earthquake | Meteorological
    district = Column(String(100), index=True, nullable=False)
    location = Column(String(160), nullable=False)
    severity = Column(String(30), nullable=False)  # Information | Advisory | Warning | Critical
    state = Column(String(20), default="ACTIVE", nullable=False)  # ACTIVE | RECENT | RESOLVED
    triggering_condition = Column(Text, nullable=False)
    observation_summary = Column(Text, nullable=False)
    data_source = Column(String(160), nullable=False)
    official_ref = Column(Text, nullable=True)
    event_timestamp = Column(String(80), nullable=False)
    freshness_status = Column(String(30), nullable=False)  # LIVE | HISTORICAL | DELAYED | SIMULATED_TEST
    data_quality_notes = Column(Text, nullable=True)
    verification_status = Column(String(40), default="PENDING_REVIEW", nullable=False)
    verified_by = Column(String(150), nullable=True)
    delivery_status = Column(String(40), default="NOT_DISPATCHED", nullable=False)
    audience = Column(String(120), default="Authorities & Opt-In Subscribers", nullable=False)
    safety_guidance = Column(Text, nullable=False)
    dedupe_key = Column(String(200), index=True, nullable=False)
    is_simulated_test = Column(Boolean, default=False, nullable=False)
    created_at = Column(String(64), nullable=False)
    updated_at = Column(String(64), nullable=False)
    resolved_at = Column(String(64), nullable=True)


class AlertAuditLog(Base):
    __tablename__ = "alert_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    alert_id = Column(Integer, nullable=True)
    alert_code = Column(String(64), nullable=True)
    action = Column(String(60), nullable=False)
    actor = Column(String(150), nullable=False)
    details = Column(Text, nullable=False)
    created_at = Column(String(64), nullable=False)


class AlertSubscription(Base):
    __tablename__ = "alert_subscriptions"

    id = Column(Integer, primary_key=True, index=True)
    subscriber_label = Column(String(120), nullable=False)
    channel = Column(String(20), nullable=False)  # email | sms
    masked_contact = Column(String(120), nullable=False)
    contact_hash = Column(String(128), unique=True, nullable=False)
    districts_json = Column(Text, nullable=False)
    categories_json = Column(Text, nullable=False)
    opt_in_confirmed = Column(Boolean, default=True, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(String(64), nullable=False)


class AuthorityRecipient(Base):
    __tablename__ = "authority_recipients"

    id = Column(Integer, primary_key=True, index=True)
    agency_name = Column(String(160), nullable=False)
    role_title = Column(String(120), nullable=False)
    district = Column(String(100), nullable=False)
    channel = Column(String(30), nullable=False)
    masked_contact = Column(String(160), nullable=False)
    is_authorized = Column(Boolean, default=True, nullable=False)
    created_at = Column(String(64), nullable=False)


class AlertThresholdConfig(Base):
    __tablename__ = "alert_thresholds"

    id = Column(Integer, primary_key=True)
    config_json = Column(Text, nullable=False)
    updated_by = Column(String(150), nullable=False)
    updated_at = Column(String(64), nullable=False)

