"""
Standard-library SQLite & Python Processor Bridge for Karnataka Disaster Intelligence.
Creates and operates on backend/disaster_intelligence.db using Python's built-in sqlite3
and existing processors/risk_engine.py, ensuring full database persistence and Python data
processing even in Node-hosted environments where pip/FastAPI are not pre-installed.
"""
from datetime import datetime, timezone, timedelta
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import sqlite3
import sys

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
RAW_DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./disaster_platform.db")
if RAW_DATABASE_URL.startswith("sqlite:///./"):
    DB_PATH = PROJECT_ROOT / RAW_DATABASE_URL.replace("sqlite:///./", "", 1)
else:
    DB_PATH = Path(RAW_DATABASE_URL.replace("sqlite:///", "", 1))
SRC_DIR = PROJECT_ROOT / "src"

if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from risk_engine import calculate_risk  # noqa: E402
from backend.processors.reservoir_processor import load_csv_telemetry, compute_reservoir_summary  # noqa: E402
from backend.processors.weather_processor import fetch_and_process_weather  # noqa: E402
from backend.processors.earthquake_processor import fetch_and_process_usgs_earthquakes  # noqa: E402
from backend.ops_bridge import init_ops_tables, handle_ops_command  # noqa: E402

IST_TZ = timezone(timedelta(hours=5, minutes=30))


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt, hex_digest = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000)
        return hmac.compare_digest(dk.hex(), hex_digest)
    except Exception:
        return False


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_conn()
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            hashed_password TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'Monitoring operator',
            agency TEXT NOT NULL DEFAULT 'Karnataka State Disaster Management Authority',
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sensor_telemetry (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            station_name TEXT NOT NULL,
            district TEXT NOT NULL,
            sensor_type TEXT NOT NULL,
            river_name TEXT,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            rainfall_mm REAL,
            discharge_m3s REAL,
            warning_level_m3s REAL,
            danger_level_m3s REAL,
            reservoir_storage_pct REAL,
            recorded_at TEXT NOT NULL,
            source_file TEXT
        );

        CREATE TABLE IF NOT EXISTS weather_observations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            district TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            temperature_c REAL,
            precipitation_mm REAL,
            rain_24h_forecast_mm REAL,
            wind_speed_kmh REAL,
            humidity_pct REAL,
            observed_at TEXT NOT NULL,
            provider TEXT DEFAULT 'Open-Meteo API'
        );

        CREATE TABLE IF NOT EXISTS earthquake_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id TEXT UNIQUE NOT NULL,
            magnitude REAL NOT NULL,
            mag_type TEXT DEFAULT 'ML',
            place TEXT NOT NULL,
            state_or_region TEXT DEFAULT 'Regional',
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            depth_km REAL DEFAULT 10.0,
            distance_km REAL DEFAULT 0.0,
            is_inside_karnataka INTEGER DEFAULT 0,
            occurred_utc TEXT NOT NULL,
            occurred_ist TEXT NOT NULL,
            source TEXT DEFAULT 'USGS',
            status TEXT DEFAULT 'REVIEWED',
            url TEXT,
            ingested_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS risk_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            station_name TEXT NOT NULL,
            district TEXT NOT NULL,
            risk_level TEXT NOT NULL,
            risk_score REAL,
            rainfall_1h_mm REAL,
            rainfall_6h_mm REAL,
            rainfall_24h_mm REAL,
            discharge_m3s REAL,
            evaluated_by TEXT NOT NULL DEFAULT 'System Engine',
            notes TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_code TEXT UNIQUE NOT NULL,
            category TEXT NOT NULL,
            district TEXT NOT NULL,
            location TEXT NOT NULL,
            severity TEXT NOT NULL,
            state TEXT NOT NULL DEFAULT 'ACTIVE',
            triggering_condition TEXT NOT NULL,
            observation_summary TEXT NOT NULL,
            data_source TEXT NOT NULL,
            official_ref TEXT,
            event_timestamp TEXT NOT NULL,
            freshness_status TEXT NOT NULL,
            data_quality_notes TEXT,
            verification_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
            verified_by TEXT,
            delivery_status TEXT NOT NULL DEFAULT 'NOT_DISPATCHED',
            audience TEXT NOT NULL DEFAULT 'Authorities & Opt-In Subscribers',
            safety_guidance TEXT NOT NULL,
            dedupe_key TEXT NOT NULL,
            is_simulated_test INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            resolved_at TEXT
        );

        CREATE TABLE IF NOT EXISTS alert_audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_id INTEGER,
            alert_code TEXT,
            action TEXT NOT NULL,
            actor TEXT NOT NULL,
            details TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS alert_subscriptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            subscriber_label TEXT NOT NULL,
            channel TEXT NOT NULL,
            masked_contact TEXT NOT NULL,
            contact_hash TEXT UNIQUE NOT NULL,
            districts_json TEXT NOT NULL,
            categories_json TEXT NOT NULL,
            opt_in_confirmed INTEGER NOT NULL DEFAULT 1,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS authority_recipients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            agency_name TEXT NOT NULL,
            role_title TEXT NOT NULL,
            district TEXT NOT NULL,
            channel TEXT NOT NULL,
            masked_contact TEXT NOT NULL,
            is_authorized INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS alert_thresholds (
            id INTEGER PRIMARY KEY,
            config_json TEXT NOT NULL,
            updated_by TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """
    )

    now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    # Seed users if empty
    if cur.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        default_users = [
            ("operator@karnataka-disaster.gov.in", "R. Kulkarni", hash_password("CoastalFlood@2026"), "Monitoring operator", "Coastal Emergency Operations Centre (EOC)", 1, now_utc),
            ("director@karnataka-disaster.gov.in", "Dr. S. Nayak", hash_password("CoastalFlood@2026"), "Administrator", "Karnataka State Disaster Management Authority", 1, now_utc),
            ("district.observer@karnataka.gov.in", "A. Rao", hash_password("CoastalFlood@2026"), "Viewer", "District Commissioner Office - Udupi", 1, now_utc),
        ]
        cur.executemany(
            "INSERT INTO users (email, full_name, hashed_password, role, agency, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            default_users,
        )

    # Seed CSV telemetry if empty
    if cur.execute("SELECT COUNT(*) FROM sensor_telemetry").fetchone()[0] == 0:
        telemetry = load_csv_telemetry(PROJECT_ROOT)
        rows = telemetry["rainfall"] + telemetry["river"]
        cur.executemany(
            """
            INSERT INTO sensor_telemetry (
                station_name, district, sensor_type, river_name, latitude, longitude,
                rainfall_mm, discharge_m3s, warning_level_m3s, danger_level_m3s,
                reservoir_storage_pct, recorded_at, source_file
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    r["station_name"], r["district"], r["sensor_type"], r["river_name"],
                    r["latitude"], r["longitude"], r["rainfall_mm"], r["discharge_m3s"],
                    r["warning_level_m3s"], r["danger_level_m3s"], r["reservoir_storage_pct"],
                    r["recorded_at"], r["source_file"],
                )
                for r in rows
            ],
        )

    # Seed baseline hydrological risk logs if empty
    if cur.execute("SELECT COUNT(*) FROM risk_logs").fetchone()[0] == 0:
        samples = [
            ("Karwar", "Uttara Kannada", 28.4, 58.0, 128.5, 920.0, 810.0, "Baseline coastal catchment screening"),
            ("Bantwal", "Dakshina Kannada", 22.0, 49.5, 118.0, 1420.0, 1310.0, "Netravati basin monitoring log"),
            ("Udupi", "Udupi", 12.6, 28.0, 62.0, 410.0, 395.0, "Swarna river routine observation"),
        ]
        for stn, dist, r1, r6, r24, disch, prev_d, note in samples:
            res = calculate_risk(r1, r6, r24, disch, prev_d, True)
            cur.execute(
                """
                INSERT INTO risk_logs (
                    station_name, district, risk_level, risk_score,
                    rainfall_1h_mm, rainfall_6h_mm, rainfall_24h_mm, discharge_m3s,
                    evaluated_by, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (stn, dist, res["risk_level"], res["risk_score"], r1, r6, r24, disch, "risk_engine.py (Startup Seed)", note, now_utc),
            )

    # Seed validated default threshold settings (grounded in IMD 24h & CWC per-station benchmarks)
    if cur.execute("SELECT COUNT(*) FROM alert_thresholds").fetchone()[0] == 0:
        default_thresholds = {
            "flood": {
                "rainfall1hWarningMm": 35.0,
                "rainfall6hWarningMm": 65.0,
                "rainfall24hAdvisoryMm": 64.5,
                "rainfall24hWarningMm": 115.5,
                "rainfall24hCriticalMm": 204.4,
                "useStationCwcThresholds": True,
                "dischargeSurgeRatePct": 15.0,
                "maxTelemetryAgeHours": 6,
            },
            "earthquake": {
                "minAdvisoryMagnitude": 3.0,
                "minWarningMagnitude": 4.0,
                "minCriticalMagnitude": 5.0,
                "maxDistanceKm": 300,
            },
        }
        cur.execute(
            "INSERT INTO alert_thresholds (id, config_json, updated_by, updated_at) VALUES (1, ?, ?, ?)",
            (json.dumps(default_thresholds), "IMD / CWC / USGS Baseline Reference", now_utc),
        )

    # Seed institutional authority desk configurations (without fake personal phone numbers)
    if cur.execute("SELECT COUNT(*) FROM authority_recipients").fetchone()[0] == 0:
        seed_authorities = [
            ("Karnataka State Disaster Management Authority (KSDMA)", "State Emergency Operations Centre (SEOC)", "All districts", "webhook", "Server Env (ALERT_WEBHOOK_URL) — Configure in Secrets", 1, now_utc),
            ("Dakshina Kannada District Authority (DDMA)", "District Emergency Operations Desk", "Dakshina Kannada", "email", "Official DDMA Desk — Configure SMTP Env", 1, now_utc),
            ("Uttara Kannada District Authority (DDMA)", "District Emergency Operations Desk", "Uttara Kannada", "email", "Official DDMA Desk — Configure SMTP Env", 1, now_utc),
            ("Udupi District Authority (DDMA)", "District Emergency Operations Desk", "Udupi", "email", "Official DDMA Desk — Configure SMTP Env", 1, now_utc),
        ]
        cur.executemany(
            """
            INSERT INTO authority_recipients (
                agency_name, role_title, district, channel, masked_contact, is_authorized, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            seed_authorities,
        )

    # Seed honest baseline alert records derived from bundled CSV observations (never claiming LIVE or DISPATCHED)
    if cur.execute("SELECT COUNT(*) FROM alerts").fetchone()[0] == 0:
        now_ist = datetime.now(IST_TZ).strftime("%d %b %Y, %H:%M IST")
        seed_alerts = [
            (
                "KDI-FLD-2026-0001",
                "Flood",
                "Dakshina Kannada",
                "Bantwal (Netravati River Basin)",
                "Warning",
                "ACTIVE",
                "Station CWC warning discharge exceeded (1,680 vs 1,300 m³/s) and 24h rainfall 215.0 mm (>204.4 mm IMD Extremely Heavy benchmark)",
                "24h Rain: 215.0 mm · Netravati Discharge: 1,680 m³/s (prev 1,440 m³/s, +16.7% surge) · Water Level: 9.8 m",
                "KSNDMC / CWC Baseline CSV Dataset",
                "https://cwc.gov.in/ | IMD 24h Rainfall Classification",
                "2026-10-29 08:30:00 IST",
                "HISTORICAL",
                "Archival monsoon dataset (>6h age); requires officer confirmation & live SCADA verification before public dispatch.",
                "PENDING_REVIEW",
                None,
                "NOT_DISPATCHED",
                "KSDMA / Dakshina Kannada DDMA",
                "Inspect low-lying Netravati floodplains near Bantwal; verify barrage gate status before any public advisory.",
                "Flood|Dakshina Kannada|Bantwal|Warning",
                0,
                now_ist,
                now_ist,
                None,
            ),
            (
                "KDI-FLD-2026-0002",
                "Flood",
                "Kodagu",
                "Bhagamandala (Upper Cauvery Basin)",
                "Warning",
                "RECENT",
                "24h rainfall 268.0 mm (>204.4 mm IMD benchmark) and Cauvery discharge 650 m³/s (>500 m³/s station warning level, +27.5% surge)",
                "24h Rain: 268.0 mm · Cauvery Discharge: 650 m³/s (prev 510 m³/s) · Water Level: 868.0 m",
                "KSNDMC / CWC Baseline CSV Dataset",
                "https://ksndmc.org/ | CWC Station Benchmark",
                "2026-10-29 08:30:00 IST",
                "HISTORICAL",
                "Baseline dataset record queued for routine officer verification review.",
                "PENDING_REVIEW",
                None,
                "NOT_DISPATCHED",
                "Kodagu DDMA & Cauvery Basin Engineers",
                "Monitor Bhagamandala–Napoklu road causeways and Madikeri slope drainage.",
                "Flood|Kodagu|Bhagamandala|Warning",
                0,
                now_ist,
                now_ist,
                None,
            ),
            (
                "KDI-FLD-2026-0003",
                "Flood",
                "Uttara Kannada",
                "Honnavar (Sharavathi Basin)",
                "Advisory",
                "RESOLVED",
                "Sharavathi discharge peaked at 1,180 m³/s (>1,000 m³/s station warning) with 174.0 mm 24h coastal rain",
                "24h Rain: 174.0 mm · Sharavathi Discharge: 1,180 m³/s · Water Level: 5.2 m",
                "KSNDMC / CWC Baseline CSV Dataset",
                "https://cwc.gov.in/",
                "2026-10-29 08:30:00 IST",
                "HISTORICAL",
                "Resolved archival screening record retained in compliance audit trail.",
                "VERIFIED_APPROVED",
                "System Archival Audit",
                "NOT_DISPATCHED",
                "Uttara Kannada DDMA",
                "Maintain routine estuarine monitoring during high-tide coincidence.",
                "Flood|Uttara Kannada|Honnavar|Advisory",
                0,
                now_ist,
                now_ist,
                now_ist,
            ),
        ]
        cur.executemany(
            """
            INSERT INTO alerts (
                alert_code, category, district, location, severity, state,
                triggering_condition, observation_summary, data_source, official_ref,
                event_timestamp, freshness_status, data_quality_notes, verification_status,
                verified_by, delivery_status, audience, safety_guidance, dedupe_key,
                is_simulated_test, created_at, updated_at, resolved_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            seed_alerts,
        )
        cur.execute(
            """
            INSERT INTO alert_audit_logs (alert_id, alert_code, action, actor, details, created_at)
            VALUES (1, 'KDI-FLD-2026-0001', 'CREATED_CANDIDATE', 'Flood Alert Engine (Startup Seed)',
                    'Generated candidate review packet from KSNDMC/CWC baseline dataset (marked HISTORICAL, pending human verification).', ?)
            """,
            (now_ist,),
        )

    conn.commit()
    init_ops_tables(conn, hash_password)
    conn.close()


def mask_contact(channel: str, contact: str) -> str:
    clean = contact.strip()
    if channel == "email" and "@" in clean:
        local, domain = clean.split("@", 1)
        masked_local = local[0] + "***" + (local[-1] if len(local) > 2 else "")
        return f"{masked_local}@{domain}"
    digits = "".join(ch for ch in clean if ch.isdigit())
    if len(digits) >= 4:
        return f"{'*' * max(4, len(digits) - 4)}{digits[-4:]}"
    return "***masked***"



def handle_command(cmd: str, payload: dict):
    init_db()
    conn = get_conn()
    cur = conn.cursor()
    now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    now_ist = datetime.now(IST_TZ).strftime("%d %b %Y, %H:%M:%S IST")

    try:
        if cmd == "health":
            return {
                "status": "ok",
                "engine": "SQLite + Python Processors (FastAPI Compatible)",
                "database": str(DB_PATH.name),
                "environment": os.environ.get("ENVIRONMENT", "development"),
                "counts": {
                    "users": cur.execute("SELECT COUNT(*) FROM users").fetchone()[0],
                    "telemetry_records": cur.execute("SELECT COUNT(*) FROM sensor_telemetry").fetchone()[0],
                    "weather_observations": cur.execute("SELECT COUNT(*) FROM weather_observations").fetchone()[0],
                    "earthquake_records": cur.execute("SELECT COUNT(*) FROM earthquake_records").fetchone()[0],
                    "risk_logs": cur.execute("SELECT COUNT(*) FROM risk_logs").fetchone()[0],
                },
                "timestamp_ist": now_ist,
            }

        if cmd == "auth_login":
            raw_ident = str(payload.get("identifier") or payload.get("email") or "").strip()
            ident_lower = raw_ident.lower()
            password = str(payload.get("password", ""))
            portal = str(payload.get("portal") or "").strip().lower()

            admin_aliases = {
                "state_admin": "state.operator@karnataka-disaster.gov.in",
                "admin": "state.operator@karnataka-disaster.gov.in",
                "state.operator": "state.operator@karnataka-disaster.gov.in",
                "seoc": "state.operator@karnataka-disaster.gov.in",
                "director": "director@karnataka-disaster.gov.in",
            }
            lookup_email = admin_aliases.get(ident_lower, ident_lower)

            matched_vol = None
            if "@" not in lookup_email and raw_ident:
                vol_row = cur.execute(
                    "SELECT id, volunteer_code, full_name, district, user_email FROM volunteers WHERE UPPER(volunteer_code) = UPPER(?) AND is_active = 1",
                    (raw_ident,),
                ).fetchone()
                if vol_row and vol_row["user_email"]:
                    matched_vol = dict(vol_row)
                    lookup_email = str(vol_row["user_email"]).strip().lower()

            row = cur.execute("SELECT * FROM users WHERE LOWER(email) = ? AND is_active = 1", (lookup_email,)).fetchone()
            if not row or not verify_password(password, row["hashed_password"]):
                return {"error": "Invalid credentials. Please check your ID/email and password.", "status_code": 401}

            user_role = row["role"]
            if portal == "admin" and user_role not in ("State Operator", "Administrator", "Monitoring operator"):
                return {
                    "error": "This account is not a State Admin / Operator account. Please sign in through the District Volunteer Login portal.",
                    "status_code": 403,
                }
            if portal == "volunteer" and user_role != "District Volunteer":
                return {
                    "error": "State Admin / Operator accounts must sign in through the State Admin / Operator Login portal.",
                    "status_code": 403,
                }

            row_keys = row.keys()
            if user_role == "District Volunteer" and not matched_vol:
                vol_by_email = cur.execute(
                    "SELECT id, volunteer_code, full_name, district FROM volunteers WHERE LOWER(user_email) = ? AND is_active = 1 ORDER BY id DESC LIMIT 1",
                    (lookup_email,),
                ).fetchone()
                if vol_by_email:
                    matched_vol = dict(vol_by_email)

            return {
                "user": {
                    "id": row["id"],
                    "email": row["email"],
                    "full_name": matched_vol["full_name"] if matched_vol else row["full_name"],
                    "role": user_role,
                    "agency": row["agency"],
                    "assigned_district": (matched_vol["district"] if matched_vol else None) or (row["assigned_district"] if "assigned_district" in row_keys else None),
                    "volunteer_id": matched_vol["id"] if matched_vol else None,
                    "volunteer_code": matched_vol["volunteer_code"] if matched_vol else None,
                    "is_demo": bool(row["is_demo"]) if "is_demo" in row_keys else False,
                }
            }

        if cmd == "auth_register":
            email = str(payload.get("email", "")).strip().lower()
            password = str(payload.get("password", ""))
            full_name = str(payload.get("full_name", "")).strip()
            role = str(payload.get("role", "Viewer"))
            if role not in ("Viewer", "District Volunteer"):
                role = "Viewer"
            agency = str(payload.get("agency", "Karnataka State Disaster Management Authority"))
            assigned_district = payload.get("assigned_district")
            if not email or len(password) < 6 or len(full_name) < 2:
                return {"error": "Valid email, full name, and 6+ char password required", "status_code": 400}
            if cur.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
                return {"error": "Email is already registered", "status_code": 409}
            cur.execute(
                "INSERT INTO users (email, full_name, hashed_password, role, agency, assigned_district, is_demo, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?)",
                (email, full_name, hash_password(password), role, agency, assigned_district, now_utc),
            )
            conn.commit()
            uid = cur.lastrowid
            return {
                "user": {
                    "id": uid,
                    "email": email,
                    "full_name": full_name,
                    "role": role,
                    "agency": agency,
                    "assigned_district": assigned_district,
                    "is_demo": False,
                }
            }

        if cmd == "auth_me":
            email = str(payload.get("email", "")).strip().lower()
            row = cur.execute("SELECT id, email, full_name, role, agency, assigned_district, is_demo FROM users WHERE email = ? AND is_active = 1", (email,)).fetchone()
            if not row:
                return {"error": "User not found", "status_code": 404}
            d = dict(row)
            d["is_demo"] = bool(d.get("is_demo"))
            return {"user": d}

        if cmd == "telemetry_rainfall":
            district = payload.get("district")
            if district and district not in ("All districts", "Coastal Karnataka"):
                rows = cur.execute(
                    "SELECT * FROM sensor_telemetry WHERE sensor_type = 'rainfall' AND district LIKE ?",
                    (f"%{district}%",),
                ).fetchall()
            else:
                rows = cur.execute("SELECT * FROM sensor_telemetry WHERE sensor_type = 'rainfall'").fetchall()
            return {"count": len(rows), "records": [dict(r) for r in rows]}

        if cmd == "telemetry_rivers":
            district = payload.get("district")
            if district and district not in ("All districts", "Coastal Karnataka"):
                rows = cur.execute(
                    "SELECT * FROM sensor_telemetry WHERE sensor_type = 'river' AND district LIKE ?",
                    (f"%{district}%",),
                ).fetchall()
            else:
                rows = cur.execute("SELECT * FROM sensor_telemetry WHERE sensor_type = 'river'").fetchall()
            return {"count": len(rows), "records": [dict(r) for r in rows]}

        if cmd == "reservoirs_summary":
            reservoirs = compute_reservoir_summary()
            return {"count": len(reservoirs), "reservoirs": reservoirs, "timestamp_ist": now_ist}

        if cmd == "weather_live":
            rows = cur.execute("SELECT * FROM weather_observations ORDER BY id DESC LIMIT 12").fetchall()
            if not rows:
                fresh = fetch_and_process_weather()
                if fresh:
                    cur.executemany(
                        """
                        INSERT INTO weather_observations (
                            district, latitude, longitude, temperature_c, precipitation_mm,
                            rain_24h_forecast_mm, wind_speed_kmh, humidity_pct, observed_at, provider
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        [
                            (
                                w["district"], w["latitude"], w["longitude"], w["temperature_c"],
                                w["precipitation_mm"], w["rain_24h_forecast_mm"], w["wind_speed_kmh"],
                                w["humidity_pct"], w["observed_at"], w["provider"],
                            )
                            for w in fresh
                        ],
                    )
                    conn.commit()
                    rows = cur.execute("SELECT * FROM weather_observations ORDER BY id DESC LIMIT 12").fetchall()
            return {"count": len(rows), "observations": [dict(r) for r in rows]}

        if cmd == "weather_sync":
            fresh = fetch_and_process_weather()
            if fresh:
                cur.execute("DELETE FROM weather_observations")
                cur.executemany(
                    """
                    INSERT INTO weather_observations (
                        district, latitude, longitude, temperature_c, precipitation_mm,
                        rain_24h_forecast_mm, wind_speed_kmh, humidity_pct, observed_at, provider
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    [
                        (
                            w["district"], w["latitude"], w["longitude"], w["temperature_c"],
                            w["precipitation_mm"], w["rain_24h_forecast_mm"], w["wind_speed_kmh"],
                            w["humidity_pct"], w["observed_at"], w["provider"],
                        )
                        for w in fresh
                    ],
                )
                conn.commit()
            return {
                "status": "LIVE_SYNCED" if fresh else "UNAVAILABLE",
                "synced_count": len(fresh),
                "message": f"Processed {len(fresh)} Karnataka hub forecasts from Open-Meteo API.",
                "timestamp_ist": now_ist,
                "records": fresh,
            }

        if cmd == "earthquakes_recent":
            rows = cur.execute("SELECT * FROM earthquake_records ORDER BY occurred_utc DESC LIMIT 50").fetchall()
            records = []
            for r in rows:
                d = dict(r)
                d["is_inside_karnataka"] = bool(d["is_inside_karnataka"])
                records.append(d)
            return {"count": len(records), "records": records}

        if cmd == "earthquakes_sync":
            radius_km = int(payload.get("radius_km", 750))
            min_mag = float(payload.get("min_magnitude", 1.5))
            fresh = fetch_and_process_usgs_earthquakes(radius_km=radius_km, min_magnitude=min_mag)
            inserted = 0
            for item in fresh:
                existing = cur.execute("SELECT id FROM earthquake_records WHERE event_id = ?", (item["event_id"],)).fetchone()
                if not existing:
                    cur.execute(
                        """
                        INSERT INTO earthquake_records (
                            event_id, magnitude, mag_type, place, state_or_region,
                            latitude, longitude, depth_km, distance_km, is_inside_karnataka,
                            occurred_utc, occurred_ist, source, status, url, ingested_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            item["event_id"], item["magnitude"], item["mag_type"], item["place"],
                            item["state_or_region"], item["latitude"], item["longitude"], item["depth_km"],
                            item["distance_km"], 1 if item["is_inside_karnataka"] else 0,
                            item["occurred_utc"], item["occurred_ist"], item["source"],
                            item["status"], item["url"], now_utc,
                        ),
                    )
                    inserted += 1
            conn.commit()
            return {
                "status": "LIVE_SYNCED",
                "synced_count": inserted,
                "message": f"Queried USGS GeoJSON API; {len(fresh)} events evaluated, {inserted} new records persisted to SQLite.",
                "timestamp_ist": now_ist,
                "records": fresh,
            }

        if cmd == "risk_logs_list":
            rows = cur.execute("SELECT * FROM risk_logs ORDER BY id DESC LIMIT 50").fetchall()
            return {"count": len(rows), "logs": [dict(r) for r in rows]}

        if cmd == "risk_logs_create":
            r1 = payload.get("rainfall_1h_mm")
            r6 = payload.get("rainfall_6h_mm")
            r24 = payload.get("rainfall_24h_mm")
            disch = payload.get("discharge_m3s")
            prev_d = payload.get("previous_discharge_m3s")
            assessment = calculate_risk(
                rainfall_1h_mm=r1,
                rainfall_6h_mm=r6,
                rainfall_24h_mm=r24,
                river_discharge=disch,
                previous_river_discharge=prev_d,
                river_data_available=disch is not None,
            )
            evaluated_by = str(payload.get("evaluated_by", "Operator"))
            notes = str(payload.get("notes") or "Hydrological screening log recorded via API")
            cur.execute(
                """
                INSERT INTO risk_logs (
                    station_name, district, risk_level, risk_score,
                    rainfall_1h_mm, rainfall_6h_mm, rainfall_24h_mm, discharge_m3s,
                    evaluated_by, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    payload["station_name"], payload["district"],
                    assessment["risk_level"], assessment["risk_score"],
                    r1, r6, r24, disch, evaluated_by, notes, now_utc,
                ),
            )
            conn.commit()
            row = cur.execute("SELECT * FROM risk_logs WHERE id = ?", (cur.lastrowid,)).fetchone()
            return dict(row)

        if cmd == "alerts_list":
            alerts_rows = cur.execute("SELECT * FROM alerts ORDER BY id DESC LIMIT 100").fetchall()
            audit_rows = cur.execute("SELECT * FROM alert_audit_logs ORDER BY id DESC LIMIT 100").fetchall()
            thresh_row = cur.execute("SELECT * FROM alert_thresholds WHERE id = 1").fetchone()
            alerts = []
            for r in alerts_rows:
                d = dict(r)
                d["is_simulated_test"] = bool(d["is_simulated_test"])
                alerts.append(d)
            thresholds = json.loads(thresh_row["config_json"]) if thresh_row else {}
            return {
                "alerts": alerts,
                "audit_logs": [dict(a) for a in audit_rows],
                "thresholds": thresholds,
                "counts": {
                    "active": sum(1 for a in alerts if a["state"] == "ACTIVE"),
                    "recent": sum(1 for a in alerts if a["state"] == "RECENT"),
                    "resolved": sum(1 for a in alerts if a["state"] == "RESOLVED"),
                    "total": len(alerts),
                },
            }

        if cmd == "alerts_get":
            alert_id = int(payload.get("id", 0))
            row = cur.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
            if not row:
                return {"error": "Alert record not found", "status_code": 404}
            d = dict(row)
            d["is_simulated_test"] = bool(d["is_simulated_test"])
            return {"alert": d}

        if cmd == "alerts_create_candidates":
            candidates = payload.get("candidates") or []
            actor = str(payload.get("actor", "Alert Engine"))
            created = []
            suppressed = []

            for c in candidates:
                category = str(c.get("category", "Flood"))[:40]
                district = str(c.get("district", "Unknown"))[:100]
                location = str(c.get("location", district))[:160]
                severity = str(c.get("severity", "Advisory"))[:30]
                state = str(c.get("state", "ACTIVE"))[:20]
                if state not in ("ACTIVE", "RECENT", "RESOLVED"):
                    state = "ACTIVE"
                triggering_condition = str(c.get("triggering_condition", "")).strip()
                observation_summary = str(c.get("observation_summary", "")).strip()
                data_source = str(c.get("data_source", "Unknown Source"))[:160]
                official_ref = str(c.get("official_ref") or "")[:300]
                event_timestamp = str(c.get("event_timestamp") or now_ist)[:80]
                freshness_status = str(c.get("freshness_status", "HISTORICAL"))[:30]
                data_quality_notes = str(c.get("data_quality_notes") or "")[:500]
                audience = str(c.get("audience") or "KSDMA / DDMA & Opt-In Subscribers")[:120]
                safety_guidance = str(c.get("safety_guidance") or "Follow official KSDMA/DDMA advisories.")[:600]
                is_sim = 1 if c.get("is_simulated_test") else 0
                dedupe_key = str(c.get("dedupe_key") or f"{category}|{district}|{location}|{severity}|{'SIM' if is_sim else 'REAL'}")[:200]

                if not triggering_condition or not observation_summary:
                    continue

                # Duplicate suppression across open ACTIVE / RECENT alerts
                existing = cur.execute(
                    "SELECT id, alert_code FROM alerts WHERE dedupe_key = ? AND state IN ('ACTIVE', 'RECENT') ORDER BY id DESC LIMIT 1",
                    (dedupe_key,),
                ).fetchone()
                if existing:
                    suppressed.append({"dedupe_key": dedupe_key, "existing_code": existing["alert_code"]})
                    cur.execute(
                        "INSERT INTO alert_audit_logs (alert_id, alert_code, action, actor, details, created_at) VALUES (?, ?, 'DUPLICATE_SUPPRESSED', ?, ?, ?)",
                        (existing["id"], existing["alert_code"], actor, f"Suppressed duplicate alert candidate for {dedupe_key}.", now_ist),
                    )
                    continue

                prefix = "SIM" if is_sim else ("EQK" if category == "Earthquake" else "FLD" if category == "Flood" else "MET")
                next_num = (cur.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM alerts").fetchone()[0])
                alert_code = f"KDI-{prefix}-2026-{next_num:04d}"

                verification_status = "PENDING_REVIEW" if freshness_status in ("LIVE", "SIMULATED_TEST") else "UNVERIFIED_CANDIDATE"
                delivery_status = "SIMULATED_TEST" if is_sim else "NOT_DISPATCHED"

                cur.execute(
                    """
                    INSERT INTO alerts (
                        alert_code, category, district, location, severity, state,
                        triggering_condition, observation_summary, data_source, official_ref,
                        event_timestamp, freshness_status, data_quality_notes, verification_status,
                        verified_by, delivery_status, audience, safety_guidance, dedupe_key,
                        is_simulated_test, created_at, updated_at, resolved_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, NULL)
                    """,
                    (
                        alert_code, category, district, location, severity, state,
                        triggering_condition, observation_summary, data_source, official_ref,
                        event_timestamp, freshness_status, data_quality_notes, verification_status,
                        delivery_status, audience, safety_guidance, dedupe_key,
                        is_sim, now_ist, now_ist,
                    ),
                )
                new_id = cur.lastrowid
                action_name = "SIMULATED_TEST_RUN" if is_sim else "CREATED_CANDIDATE"
                cur.execute(
                    "INSERT INTO alert_audit_logs (alert_id, alert_code, action, actor, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (
                        new_id,
                        alert_code,
                        action_name,
                        actor,
                        f"{category} ({severity}) queued for {district} ({location}) · Freshness: {freshness_status}",
                        now_ist,
                    ),
                )
                row = cur.execute("SELECT * FROM alerts WHERE id = ?", (new_id,)).fetchone()
                d = dict(row)
                d["is_simulated_test"] = bool(d["is_simulated_test"])
                created.append(d)

            conn.commit()
            return {"created_count": len(created), "suppressed_count": len(suppressed), "created": created, "suppressed": suppressed}

        if cmd == "alerts_verify":
            alert_id = int(payload.get("id", 0))
            decision = str(payload.get("decision", "APPROVE")).upper()
            actor = str(payload.get("actor", "Authorized Officer"))
            note = str(payload.get("note") or "").strip()

            row = cur.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
            if not row:
                return {"error": "Alert record not found", "status_code": 404}

            if decision == "REJECT":
                cur.execute(
                    "UPDATE alerts SET verification_status = 'REJECTED', verified_by = ?, state = 'RESOLVED', resolved_at = ?, updated_at = ? WHERE id = ?",
                    (actor, now_ist, now_ist, alert_id),
                )
                cur.execute(
                    "INSERT INTO alert_audit_logs (alert_id, alert_code, action, actor, details, created_at) VALUES (?, ?, 'REJECTED', ?, ?, ?)",
                    (alert_id, row["alert_code"], actor, note or "Alert candidate rejected and closed during officer verification.", now_ist),
                )
            else:
                cur.execute(
                    "UPDATE alerts SET verification_status = 'VERIFIED_APPROVED', verified_by = ?, updated_at = ? WHERE id = ?",
                    (actor, now_ist, alert_id),
                )
                cur.execute(
                    "INSERT INTO alert_audit_logs (alert_id, alert_code, action, actor, details, created_at) VALUES (?, ?, 'VERIFIED_APPROVED', ?, ?, ?)",
                    (alert_id, row["alert_code"], actor, note or "Officer verified observation telemetry and approved alert packet.", now_ist),
                )
            conn.commit()
            updated = dict(cur.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone())
            updated["is_simulated_test"] = bool(updated["is_simulated_test"])
            return {"alert": updated}

        if cmd == "alerts_resolve":
            alert_id = int(payload.get("id", 0))
            actor = str(payload.get("actor", "Authorized Officer"))
            note = str(payload.get("note") or "").strip()
            row = cur.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
            if not row:
                return {"error": "Alert record not found", "status_code": 404}
            cur.execute(
                "UPDATE alerts SET state = 'RESOLVED', resolved_at = ?, updated_at = ? WHERE id = ?",
                (now_ist, now_ist, alert_id),
            )
            cur.execute(
                "INSERT INTO alert_audit_logs (alert_id, alert_code, action, actor, details, created_at) VALUES (?, ?, 'RESOLVED', ?, ?, ?)",
                (alert_id, row["alert_code"], actor, note or "Alert marked resolved after threat subsided or archival clearance.", now_ist),
            )
            conn.commit()
            updated = dict(cur.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone())
            updated["is_simulated_test"] = bool(updated["is_simulated_test"])
            return {"alert": updated}

        if cmd == "alerts_record_dispatch":
            alert_id = int(payload.get("id", 0))
            delivery_status = str(payload.get("delivery_status", "PROVIDER_UNCONFIGURED"))
            actor = str(payload.get("actor", "Authorized Officer"))
            details = str(payload.get("details", "Dispatch attempted"))

            row = cur.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
            if not row:
                return {"error": "Alert record not found", "status_code": 404}

            cur.execute(
                "UPDATE alerts SET delivery_status = ?, updated_at = ? WHERE id = ?",
                (delivery_status, now_ist, alert_id),
            )
            cur.execute(
                "INSERT INTO alert_audit_logs (alert_id, alert_code, action, actor, details, created_at) VALUES (?, ?, 'DISPATCH_ATTEMPT', ?, ?, ?)",
                (alert_id, row["alert_code"], actor, details, now_ist),
            )
            conn.commit()
            updated = dict(cur.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone())
            updated["is_simulated_test"] = bool(updated["is_simulated_test"])
            return {"alert": updated}

        if cmd == "subscriptions_list":
            rows = cur.execute(
                "SELECT id, subscriber_label, channel, masked_contact, districts_json, categories_json, opt_in_confirmed, is_active, created_at FROM alert_subscriptions ORDER BY id DESC"
            ).fetchall()
            subs = []
            for r in rows:
                subs.append({
                    "id": r["id"],
                    "subscriber_label": r["subscriber_label"],
                    "channel": r["channel"],
                    "masked_contact": r["masked_contact"],
                    "districts": json.loads(r["districts_json"]),
                    "categories": json.loads(r["categories_json"]),
                    "opt_in_confirmed": bool(r["opt_in_confirmed"]),
                    "is_active": bool(r["is_active"]),
                    "created_at": r["created_at"],
                })
            return {"count": len(subs), "subscriptions": subs}

        if cmd == "subscriptions_create":
            label = str(payload.get("subscriber_label", "")).strip()[:120]
            channel = str(payload.get("channel", "email")).lower()
            contact = str(payload.get("contact", "")).strip()
            districts = payload.get("districts") or []
            categories = payload.get("categories") or ["Flood", "Earthquake"]
            opt_in = bool(payload.get("opt_in_confirmed", False))

            if not opt_in:
                return {"error": "Explicit user opt-in consent is required for public notifications.", "status_code": 400}
            if channel not in ("email", "sms"):
                return {"error": "Channel must be email or sms.", "status_code": 400}
            if channel == "email" and ("@" not in contact or "." not in contact.split("@")[-1]):
                return {"error": "Valid email address required.", "status_code": 400}
            if channel == "sms" and len("".join(ch for ch in contact if ch.isdigit())) < 10:
                return {"error": "Valid 10+ digit mobile number required.", "status_code": 400}
            if not districts:
                return {"error": "Select at least one Karnataka district.", "status_code": 400}

            contact_hash = hashlib.sha256(f"{channel}:{contact.lower()}".encode("utf-8")).hexdigest()
            masked = mask_contact(channel, contact)
            existing = cur.execute("SELECT id FROM alert_subscriptions WHERE contact_hash = ?", (contact_hash,)).fetchone()
            if existing:
                cur.execute(
                    "UPDATE alert_subscriptions SET subscriber_label = ?, districts_json = ?, categories_json = ?, is_active = 1 WHERE id = ?",
                    (label or "District Resident", json.dumps(districts), json.dumps(categories), existing["id"]),
                )
                sub_id = existing["id"]
            else:
                cur.execute(
                    """
                    INSERT INTO alert_subscriptions (
                        subscriber_label, channel, masked_contact, contact_hash,
                        districts_json, categories_json, opt_in_confirmed, is_active, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?)
                    """,
                    (label or "District Resident", channel, masked, contact_hash, json.dumps(districts), json.dumps(categories), now_ist),
                )
                sub_id = cur.lastrowid
            conn.commit()
            row = cur.execute(
                "SELECT id, subscriber_label, channel, masked_contact, districts_json, categories_json, opt_in_confirmed, is_active, created_at FROM alert_subscriptions WHERE id = ?",
                (sub_id,),
            ).fetchone()
            return {
                "subscription": {
                    "id": row["id"],
                    "subscriber_label": row["subscriber_label"],
                    "channel": row["channel"],
                    "masked_contact": row["masked_contact"],
                    "districts": json.loads(row["districts_json"]),
                    "categories": json.loads(row["categories_json"]),
                    "opt_in_confirmed": bool(row["opt_in_confirmed"]),
                    "is_active": bool(row["is_active"]),
                    "created_at": row["created_at"],
                }
            }

        if cmd == "subscriptions_remove":
            sub_id = int(payload.get("id", 0))
            cur.execute("DELETE FROM alert_subscriptions WHERE id = ?", (sub_id,))
            conn.commit()
            return {"deleted": True, "id": sub_id}

        if cmd == "authorities_list":
            rows = cur.execute("SELECT * FROM authority_recipients ORDER BY id ASC").fetchall()
            items = []
            for r in rows:
                d = dict(r)
                d["is_authorized"] = bool(d["is_authorized"])
                items.append(d)
            return {"count": len(items), "authorities": items}

        if cmd == "authorities_create":
            agency = str(payload.get("agency_name", "")).strip()[:160]
            role_title = str(payload.get("role_title", "")).strip()[:120]
            district = str(payload.get("district", "All districts")).strip()[:100]
            channel = str(payload.get("channel", "email")).lower()
            contact_raw = str(payload.get("contact", "")).strip()
            if not agency or not role_title or not contact_raw:
                return {"error": "Agency name, role, and routing identifier are required.", "status_code": 400}
            masked = mask_contact(channel if channel in ("email", "sms") else "email", contact_raw) if channel != "webhook" else "HTTPS Webhook Configured"
            cur.execute(
                """
                INSERT INTO authority_recipients (agency_name, role_title, district, channel, masked_contact, is_authorized, created_at)
                VALUES (?, ?, ?, ?, ?, 1, ?)
                """,
                (agency, role_title, district, channel, masked, now_ist),
            )
            conn.commit()
            row = cur.execute("SELECT * FROM authority_recipients WHERE id = ?", (cur.lastrowid,)).fetchone()
            d = dict(row)
            d["is_authorized"] = bool(d["is_authorized"])
            return {"authority": d}

        if cmd == "authorities_remove":
            auth_id = int(payload.get("id", 0))
            cur.execute("DELETE FROM authority_recipients WHERE id = ?", (auth_id,))
            conn.commit()
            return {"deleted": True, "id": auth_id}

        if cmd == "thresholds_save":
            config = payload.get("config")
            actor = str(payload.get("actor", "Authorized Officer"))
            if not isinstance(config, dict):
                return {"error": "Invalid threshold configuration object.", "status_code": 400}
            cur.execute(
                "INSERT OR REPLACE INTO alert_thresholds (id, config_json, updated_by, updated_at) VALUES (1, ?, ?, ?)",
                (json.dumps(config), actor, now_ist),
            )
            cur.execute(
                "INSERT INTO alert_audit_logs (alert_id, alert_code, action, actor, details, created_at) VALUES (NULL, NULL, 'THRESHOLD_UPDATED', ?, 'Updated configurable flood & earthquake alert thresholds.', ?)",
                (actor, now_ist),
            )
            conn.commit()
            return {"thresholds": config, "updated_by": actor, "updated_at": now_ist}

        ops_result = handle_ops_command(conn, cmd, payload)
        if ops_result is not None:
            return ops_result

        return {"error": f"Unknown command: {cmd}", "status_code": 400}
    finally:
        conn.close()


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "health"
    if len(sys.argv) > 2:
        if sys.argv[2] == "--stdin":
            raw = sys.stdin.read().strip()
            payload = json.loads(raw) if raw else {}
        else:
            payload = json.loads(sys.argv[2])
    else:
        payload = {}
    result = handle_command(cmd, payload)
    print(json.dumps(result))
