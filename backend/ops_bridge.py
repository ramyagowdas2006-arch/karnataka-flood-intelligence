"""
State Disaster Operations, 31-District Volunteer Management, Incident Workflow,
Karnataka Safe Map, and After-Disaster Recovery SQLite Operations Module.
"""
from datetime import datetime, timezone, timedelta
import json
import sqlite3
from typing import Any, Dict, List, Optional

IST_TZ = timezone(timedelta(hours=5, minutes=30))

KARNATAKA_DISTRICTS_META = [
    {"id": "belagavi", "name": "Belagavi", "division": "Belagavi", "hq": "Belagavi", "lat": 15.8497, "lng": 74.4977},
    {"id": "bagalkot", "name": "Bagalkot", "division": "Belagavi", "hq": "Bagalkot", "lat": 16.1691, "lng": 75.6615},
    {"id": "vijayapura", "name": "Vijayapura", "division": "Belagavi", "hq": "Vijayapura", "lat": 16.8302, "lng": 75.7100},
    {"id": "dharwad", "name": "Dharwad", "division": "Belagavi", "hq": "Dharwad", "lat": 15.4589, "lng": 75.0078},
    {"id": "gadag", "name": "Gadag", "division": "Belagavi", "hq": "Gadag", "lat": 15.4319, "lng": 75.6359},
    {"id": "haveri", "name": "Haveri", "division": "Belagavi", "hq": "Haveri", "lat": 14.7950, "lng": 75.3990},
    {"id": "uttara_kannada", "name": "Uttara Kannada", "division": "Coastal", "hq": "Karwar", "lat": 14.8100, "lng": 74.1300},
    {"id": "kalaburagi", "name": "Kalaburagi", "division": "Kalaburagi", "hq": "Kalaburagi", "lat": 17.3297, "lng": 76.8343},
    {"id": "bidar", "name": "Bidar", "division": "Kalaburagi", "hq": "Bidar", "lat": 17.9104, "lng": 77.5199},
    {"id": "raichur", "name": "Raichur", "division": "Kalaburagi", "hq": "Raichur", "lat": 16.2008, "lng": 77.3556},
    {"id": "koppal", "name": "Koppal", "division": "Kalaburagi", "hq": "Koppal", "lat": 15.3450, "lng": 76.1550},
    {"id": "ballari", "name": "Ballari", "division": "Kalaburagi", "hq": "Ballari", "lat": 15.1394, "lng": 76.9214},
    {"id": "vijayanagara", "name": "Vijayanagara", "division": "Kalaburagi", "hq": "Hosapete", "lat": 15.2700, "lng": 76.3900},
    {"id": "yadgir", "name": "Yadgir", "division": "Kalaburagi", "hq": "Yadgir", "lat": 16.7700, "lng": 77.1300},
    {"id": "shivamogga", "name": "Shivamogga", "division": "Mysuru", "hq": "Shivamogga", "lat": 13.9299, "lng": 75.5681},
    {"id": "chikkamagaluru", "name": "Chikkamagaluru", "division": "Mysuru", "hq": "Chikkamagaluru", "lat": 13.3153, "lng": 75.7754},
    {"id": "dakshina_kannada", "name": "Dakshina Kannada", "division": "Coastal", "hq": "Mangaluru", "lat": 12.9141, "lng": 74.8560},
    {"id": "udupi", "name": "Udupi", "division": "Coastal", "hq": "Udupi", "lat": 13.3400, "lng": 74.7400},
    {"id": "kodagu", "name": "Kodagu", "division": "Mysuru", "hq": "Madikeri", "lat": 12.4244, "lng": 75.7382},
    {"id": "hassan", "name": "Hassan", "division": "Mysuru", "hq": "Hassan", "lat": 13.0033, "lng": 76.1004},
    {"id": "mandya", "name": "Mandya", "division": "Mysuru", "hq": "Mandya", "lat": 12.5200, "lng": 76.9000},
    {"id": "mysuru", "name": "Mysuru", "division": "Mysuru", "hq": "Mysuru", "lat": 12.2958, "lng": 76.6394},
    {"id": "chamarajanagar", "name": "Chamarajanagar", "division": "Mysuru", "hq": "Chamarajanagar", "lat": 11.9261, "lng": 76.9437},
    {"id": "bengaluru_urban", "name": "Bengaluru Urban", "division": "Bengaluru", "hq": "Bengaluru", "lat": 12.9716, "lng": 77.5946},
    {"id": "bengaluru_rural", "name": "Bengaluru Rural", "division": "Bengaluru", "hq": "Bengaluru", "lat": 13.2200, "lng": 77.5800},
    {"id": "ramanagara", "name": "Ramanagara", "division": "Bengaluru", "hq": "Ramanagara", "lat": 12.7209, "lng": 77.2799},
    {"id": "kolar", "name": "Kolar", "division": "Bengaluru", "hq": "Kolar", "lat": 13.1367, "lng": 78.1291},
    {"id": "chikkaballapura", "name": "Chikkaballapura", "division": "Bengaluru", "hq": "Chikkaballapura", "lat": 13.4355, "lng": 77.7275},
    {"id": "tumakuru", "name": "Tumakuru", "division": "Bengaluru", "hq": "Tumakuru", "lat": 13.3379, "lng": 77.1010},
    {"id": "chitradurga", "name": "Chitradurga", "division": "Bengaluru", "hq": "Chitradurga", "lat": 14.2251, "lng": 76.3980},
    {"id": "davanagere", "name": "Davanagere", "division": "Bengaluru", "hq": "Davanagere", "lat": 14.4644, "lng": 75.9218},
]

DISTRICT_NAMES = {d["name"] for d in KARNATAKA_DISTRICTS_META}
DISTRICT_META_BY_NAME = {d["name"]: d for d in KARNATAKA_DISTRICTS_META}

VALID_DISTRICT_STATUSES = {"Normal", "Alert", "Emergency", "Response in Progress", "Resolved"}
VALID_AVAILABILITY = {"Available", "Deployed", "On Standby", "Off Duty", "Inactive"}
VALID_SEVERITIES = {"Low", "Moderate", "High", "Severe"}
VALID_RESPONSE_STATUSES = {
    "Reported",
    "Verified",
    "Volunteers Assigned",
    "Assessment Underway",
    "Evacuation & Relief",
    "Resolved",
}
VALID_FEATURE_TYPES = {
    "affected_area",
    "flood_prone",
    "blocked_road",
    "safe_route",
    "hospital",
    "emergency_shelter",
    "relief_camp",
    "fire_emergency",
    "assembly_point",
}


def resolve_district_name(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    cleaned = raw.strip().lower().replace("_", " ").replace("-", " ")
    aliases = {
        "davangere": "Davanagere",
        "bangalore urban": "Bengaluru Urban",
        "bangalore rural": "Bengaluru Rural",
        "mysore": "Mysuru",
        "belgaum": "Belagavi",
        "bellary": "Ballari",
        "bijapur": "Vijayapura",
        "gulbarga": "Kalaburagi",
        "shimoga": "Shivamogga",
        "tumkur": "Tumakuru",
        "chikmagalur": "Chikkamagaluru",
        "chickballapur": "Chikkaballapura",
    }
    if cleaned in aliases:
        return aliases[cleaned]
    for d in KARNATAKA_DISTRICTS_META:
        if d["name"].lower() == cleaned or d["id"].replace("_", " ") == cleaned:
            return d["name"]
    return None


def now_ist_str() -> str:
    return datetime.now(IST_TZ).strftime("%d %b %Y, %H:%M:%S IST")


def init_ops_tables(conn: sqlite3.Connection, hash_password_fn):
    cur = conn.cursor()
    now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    now_ist = now_ist_str()

    # Safe column migrations on users table
    user_cols = [r[1] for r in cur.execute("PRAGMA table_info(users)").fetchall()]
    if "assigned_district" not in user_cols:
        cur.execute("ALTER TABLE users ADD COLUMN assigned_district TEXT")
    if "is_demo" not in user_cols:
        cur.execute("ALTER TABLE users ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0")

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS district_statuses (
            district TEXT PRIMARY KEY,
            division TEXT NOT NULL,
            headquarters TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Normal',
            needs_additional_volunteers INTEGER NOT NULL DEFAULT 0,
            additional_volunteers_needed INTEGER NOT NULL DEFAULT 0,
            notes TEXT,
            updated_by TEXT NOT NULL DEFAULT 'State EOC',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS volunteers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            volunteer_code TEXT UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            district TEXT NOT NULL,
            assigned_area TEXT NOT NULL,
            phone TEXT NOT NULL,
            emergency_contact TEXT NOT NULL,
            skills_training TEXT NOT NULL,
            availability_status TEXT NOT NULL DEFAULT 'Available',
            current_assignment TEXT NOT NULL DEFAULT 'Standby at District EOC',
            is_active INTEGER NOT NULL DEFAULT 1,
            is_demo INTEGER NOT NULL DEFAULT 0,
            location_sharing_enabled INTEGER NOT NULL DEFAULT 0,
            shared_lat REAL,
            shared_lng REAL,
            user_email TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS volunteer_assignments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            volunteer_id INTEGER NOT NULL,
            district TEXT NOT NULL,
            incident_id INTEGER,
            assigned_area TEXT NOT NULL,
            assignment_role TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Active',
            assigned_by TEXT NOT NULL,
            notes TEXT,
            assigned_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS emergency_incidents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            incident_code TEXT UNIQUE NOT NULL,
            disaster_type TEXT NOT NULL,
            district TEXT NOT NULL,
            location_detail TEXT NOT NULL,
            latitude REAL,
            longitude REAL,
            occurred_at TEXT NOT NULL,
            description TEXT NOT NULL,
            severity TEXT NOT NULL,
            reported_by TEXT NOT NULL,
            reporter_role TEXT NOT NULL,
            verification_status TEXT NOT NULL DEFAULT 'Pending Verification',
            verified_by TEXT,
            assigned_volunteer_ids_json TEXT NOT NULL DEFAULT '[]',
            people_needing_assistance INTEGER,
            people_assistance_verified INTEGER NOT NULL DEFAULT 0,
            response_status TEXT NOT NULL DEFAULT 'Reported',
            workflow_step INTEGER NOT NULL DEFAULT 1,
            photo_data_url TEXT,
            photo_caption TEXT,
            is_demo INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            resolved_at TEXT
        );

        CREATE TABLE IF NOT EXISTS incident_updates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            incident_id INTEGER NOT NULL,
            workflow_step INTEGER NOT NULL,
            action TEXT NOT NULL,
            status_snapshot TEXT NOT NULL,
            actor_name TEXT NOT NULL,
            actor_role TEXT NOT NULL,
            notes TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS volunteer_tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            task_code TEXT UNIQUE NOT NULL,
            district TEXT NOT NULL,
            incident_id INTEGER,
            assigned_volunteer_id INTEGER,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            priority TEXT NOT NULL DEFAULT 'Normal',
            status TEXT NOT NULL DEFAULT 'Pending',
            completion_notes TEXT,
            assigned_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            completed_at TEXT
        );

        CREATE TABLE IF NOT EXISTS operations_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            district TEXT NOT NULL,
            sender_name TEXT NOT NULL,
            sender_role TEXT NOT NULL,
            recipient_scope TEXT NOT NULL,
            message_type TEXT NOT NULL,
            subject TEXT NOT NULL,
            body TEXT NOT NULL,
            incident_id INTEGER,
            delivery_confirmed INTEGER NOT NULL DEFAULT 1,
            delivery_status TEXT NOT NULL DEFAULT 'Confirmed in Operations DB',
            read_at TEXT,
            acknowledged_at TEXT,
            acknowledged_by TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS safe_map_features (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            district TEXT NOT NULL,
            feature_type TEXT NOT NULL,
            name TEXT NOT NULL,
            location_detail TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            route_coords_json TEXT,
            color_category TEXT NOT NULL,
            verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED_REPORT',
            capacity_or_notes TEXT,
            road_status TEXT,
            verified_by TEXT,
            available_beds INTEGER,
            total_beds INTEGER,
            beds_verified_at TEXT,
            bed_data_source TEXT,
            emergency_contact TEXT,
            is_demo INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS recovery_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            report_code TEXT UNIQUE NOT NULL,
            district TEXT NOT NULL,
            incident_id INTEGER,
            title TEXT NOT NULL,
            verified_affected_locations TEXT NOT NULL,
            relief_shelter_summary TEXT NOT NULL,
            pending_assistance_requests TEXT NOT NULL,
            road_infrastructure_status TEXT NOT NULL,
            recovery_activities TEXT NOT NULL,
            lessons_learned TEXT NOT NULL,
            generated_by TEXT NOT NULL,
            is_demo INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """
    )

    safe_map_cols = {r[1] for r in cur.execute("PRAGMA table_info(safe_map_features)").fetchall()}
    safe_map_migrations = {
        "available_beds": "INTEGER",
        "total_beds": "INTEGER",
        "beds_verified_at": "TEXT",
        "bed_data_source": "TEXT",
        "emergency_contact": "TEXT",
    }
    for column, definition in safe_map_migrations.items():
        if column not in safe_map_cols:
            cur.execute(f"ALTER TABLE safe_map_features ADD COLUMN {column} {definition}")

    # Seed State Operator, Viewer, and all 31 individual District Volunteer accounts (clearly marked DEMO)
    demo_pw_hash = hash_password_fn("CoastalFlood@2026")
    ops_accounts = [
        (
            "state.operator@karnataka-disaster.gov.in",
            "State Operations Controller (DEMO)",
            demo_pw_hash,
            "State Operator",
            "Karnataka State Emergency Operations Centre (SEOC)",
            None,
            1,
        ),
        (
            "viewer@karnataka-disaster.gov.in",
            "Public Safety Viewer (DEMO)",
            demo_pw_hash,
            "Viewer",
            "Public Information Portal",
            None,
            1,
        ),
    ]
    for d in KARNATAKA_DISTRICTS_META:
        ops_accounts.append(
            (
                f"volunteer.{d['id']}@karnataka-disaster.gov.in",
                f"{d['name']} Volunteer Unit (DEMO)",
                demo_pw_hash,
                "District Volunteer",
                f"{d['name']} District Emergency Operations Desk",
                d["name"],
                1,
            )
        )

    for email, full_name, hashed_pw, role, agency, assigned_dist, is_demo in ops_accounts:
        existing = cur.execute("SELECT id, role, assigned_district FROM users WHERE email = ?", (email,)).fetchone()
        if not existing:
            cur.execute(
                """
                INSERT INTO users (email, full_name, hashed_password, role, agency, is_active, created_at, assigned_district, is_demo)
                VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
                """,
                (email, full_name, hashed_pw, role, agency, now_utc, assigned_dist, is_demo),
            )

    # Seed 31 district statuses if empty
    if cur.execute("SELECT COUNT(*) FROM district_statuses").fetchone()[0] == 0:
        for d in KARNATAKA_DISTRICTS_META:
            status = "Normal"
            needs_more = 0
            needed_count = 0
            note = "Routine monitoring posture."
            if d["name"] == "Kodagu":
                status = "Response in Progress"
                needs_more = 1
                needed_count = 2
                note = "DEMO training drill active for hillslope drainage inspection."
            elif d["name"] == "Dakshina Kannada":
                status = "Alert"
                note = "DEMO training drill watch along Netravati low-lying corridor."
            cur.execute(
                """
                INSERT INTO district_statuses (
                    district, division, headquarters, status,
                    needs_additional_volunteers, additional_volunteers_needed,
                    notes, updated_by, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (d["name"], d["division"], d["hq"], status, needs_more, needed_count, note, "State EOC Seed (DEMO)", now_ist),
            )

    # Seed DEMO coordinator volunteer records (never fake personal details or fake private phones)
    if cur.execute("SELECT COUNT(*) FROM volunteers").fetchone()[0] == 0:
        featured = [
            ("Bengaluru Urban", "Bengaluru South & Yelahanka Ward Desk", "First Aid, Urban Drainage Assessment", "Available", "Standby — Bengaluru Urban Volunteer Dashboard"),
            ("Mysuru", "Mysuru City & Nanjangud Corridor Desk", "Flood Evacuation Support, Crowd Coordination", "Available", "Standby — Mysuru Volunteer Dashboard"),
            ("Davanagere", "Davanagere & Harihara Tungabhadra Bank", "River Gauge Observation, Shelter Logistics", "Available", "Standby — Davanagere Volunteer Dashboard"),
            ("Dharwad", "Hubballi-Dharwad & Kalghatgi Desk", "Road Clearance Liaison, Medical First Aid", "Available", "Standby — Dharwad Volunteer Dashboard"),
            ("Belagavi", "Belagavi & Chikkodi Krishna Basin Desk", "Flood Boat Coordination, Relief Camp Intake", "On Standby", "Standby — Belagavi Volunteer Dashboard"),
            ("Kodagu", "Madikeri & Bhagamandala Hillslope Desk", "Landslide Spotter, Ghat Corridor Check", "Deployed", "DEMO-INC-2026-0001 Field Assessment"),
            ("Dakshina Kannada", "Mangaluru & Bantwal Netravati Desk", "Coastal Flood Assessment, Boat Liaison", "On Standby", "DEMO-INC-2026-0002 Pre-Deployment Watch"),
            ("Udupi", "Udupi & Kundapura Coastal Desk", "Coastal Evacuation Support, First Aid", "Available", "Standby — Udupi Volunteer Dashboard"),
            ("Uttara Kannada", "Karwar & Honnavar Estuarine Desk", "Estuarine Monitoring, Relief Distribution", "Available", "Standby — Uttara Kannada Volunteer Dashboard"),
        ]
        for idx, (dist, area, skills, avail, assign_lbl) in enumerate(featured, start=1):
            meta = DISTRICT_META_BY_NAME[dist]
            cur.execute(
                """
                INSERT INTO volunteers (
                    volunteer_code, full_name, district, assigned_area, phone, emergency_contact,
                    skills_training, availability_status, current_assignment,
                    is_active, is_demo, location_sharing_enabled, shared_lat, shared_lng,
                    user_email, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, ?, ?, ?, ?, ?)
                """,
                (
                    f"DEMO-VOL-{meta['id'][:4].upper()}-{idx:02d}",
                    f"DEMO Volunteer Desk — {dist}",
                    dist,
                    area,
                    "DEMO Desk · District EOC 1077",
                    "1070 / 112 (Official EOC)",
                    skills,
                    avail,
                    assign_lbl,
                    meta["lat"],
                    meta["lng"],
                    f"volunteer.{meta['id']}@karnataka-disaster.gov.in",
                    now_ist,
                    now_ist,
                ),
            )

    # Seed clearly labeled DEMO incidents covering active workflow and resolved recovery example
    if cur.execute("SELECT COUNT(*) FROM emergency_incidents").fetchone()[0] == 0:
        cur.execute(
            """
            INSERT INTO emergency_incidents (
                incident_code, disaster_type, district, location_detail, latitude, longitude,
                occurred_at, description, severity, reported_by, reporter_role,
                verification_status, verified_by, assigned_volunteer_ids_json,
                people_needing_assistance, people_assistance_verified,
                response_status, workflow_step, is_demo, created_at, updated_at, resolved_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)
            """,
            (
                "DEMO-INC-2026-0001",
                "Landslide",
                "Kodagu",
                "DEMO Zone: Madikeri–Bhagamandala Hillslope Corridor (Simulated Training Drill)",
                12.404,
                75.612,
                now_ist,
                "[DEMO DRILL] Simulated slope saturation and roadway debris blocking single lane during training workflow.",
                "High",
                "Kodagu Volunteer Unit (DEMO)",
                "District Volunteer",
                "Verified",
                "State Operations Controller (DEMO)",
                json.dumps([6]),
                14,
                1,
                "Assessment Underway",
                6,
                now_ist,
                now_ist,
            ),
        )
        inc1_id = cur.lastrowid
        cur.execute(
            """
            INSERT INTO incident_updates (incident_id, workflow_step, action, status_snapshot, actor_name, actor_role, notes, created_at)
            VALUES (?, 6, 'FIELD_ASSESSMENT', 'Assessment Underway', 'Kodagu Volunteer Unit (DEMO)', 'District Volunteer',
                    '[DEMO] Initial training assessment submitted: 14 simulated commuters requiring escorted detour via verified alternate corridor.', ?)
            """,
            (inc1_id, now_ist),
        )

        cur.execute(
            """
            INSERT INTO emergency_incidents (
                incident_code, disaster_type, district, location_detail, latitude, longitude,
                occurred_at, description, severity, reported_by, reporter_role,
                verification_status, verified_by, assigned_volunteer_ids_json,
                people_needing_assistance, people_assistance_verified,
                response_status, workflow_step, is_demo, created_at, updated_at, resolved_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
            """,
            (
                "DEMO-INC-2026-0002",
                "Flood",
                "Mysuru",
                "DEMO Zone: Nanjangud Low-Lying Ward Sample (Resolved Training Record)",
                12.120,
                76.680,
                now_ist,
                "[DEMO DRILL] Completed training walkthrough of waterlogging check, shelter coordination, and post-event recovery reporting.",
                "Moderate",
                "Mysuru Volunteer Unit (DEMO)",
                "District Volunteer",
                "Verified",
                "State Operations Controller (DEMO)",
                json.dumps([2]),
                0,
                1,
                "Resolved",
                10,
                now_ist,
                now_ist,
                now_ist,
            ),
        )
        inc2_id = cur.lastrowid
        cur.execute(
            """
            INSERT INTO incident_updates (incident_id, workflow_step, action, status_snapshot, actor_name, actor_role, notes, created_at)
            VALUES (?, 10, 'INCIDENT_RESOLVED', 'Resolved', 'State Operations Controller (DEMO)', 'State Operator',
                    '[DEMO] Training exercise completed and moved to After-Disaster Recovery report.', ?)
            """,
            (inc2_id, now_ist),
        )

    # Seed DEMO tasks & messages
    if cur.execute("SELECT COUNT(*) FROM volunteer_tasks").fetchone()[0] == 0:
        cur.execute(
            """
            INSERT INTO volunteer_tasks (
                task_code, district, incident_id, assigned_volunteer_id, title, description,
                priority, status, assigned_by, created_at, updated_at
            ) VALUES (?, ?, 1, 6, ?, ?, 'High', 'In Progress', ?, ?, ?)
            """,
            (
                "DEMO-TSK-2026-01",
                "Kodagu",
                "[DEMO] Inspect Madikeri–Bhagamandala Causeway & Report Assistance Needs",
                "Check simulated culvert blockage, confirm safe assembly access, and update verified assistance count.",
                "State Operations Controller (DEMO)",
                now_ist,
                now_ist,
            ),
        )
        cur.execute(
            """
            INSERT INTO volunteer_tasks (
                task_code, district, incident_id, assigned_volunteer_id, title, description,
                priority, status, completion_notes, assigned_by, created_at, updated_at, completed_at
            ) VALUES (?, ?, 2, 2, ?, ?, 'Normal', 'Completed', ?, ?, ?, ?, ?)
            """,
            (
                "DEMO-TSK-2026-02",
                "Mysuru",
                "[DEMO] Verify Nanjangud Relief Assembly Point Signage",
                "Confirm assembly signage and road clearance in training scenario.",
                "Verified access road clear and relief signage intact during DEMO drill.",
                "State Operations Controller (DEMO)",
                now_ist,
                now_ist,
                now_ist,
            ),
        )

    if cur.execute("SELECT COUNT(*) FROM operations_messages").fetchone()[0] == 0:
        cur.execute(
            """
            INSERT INTO operations_messages (
                district, sender_name, sender_role, recipient_scope, message_type,
                subject, body, incident_id, delivery_confirmed, delivery_status, created_at
            ) VALUES (?, ?, 'State Operator', 'District Volunteers', 'Emergency Instruction', ?, ?, 1, 1, 'Confirmed in Operations DB', ?)
            """,
            (
                "Kodagu",
                "State Operations Controller (DEMO)",
                "[DEMO INSTRUCTION] Follow Safety Protocol on Hillslope Inspection",
                "Prioritize personal safety; do not enter unstable slope toe zones. Report people needing assistance and confirm safe detour coordinates via the District Volunteer Dashboard.",
                now_ist,
            ),
        )

    # Seed Safe Map features STRICTLY tagged DEMO (never fake real shelters or fake safe routes)
    if cur.execute("SELECT COUNT(*) FROM safe_map_features").fetchone()[0] == 0:
        demo_features = [
            (
                "Kodagu",
                "affected_area",
                "DEMO Affected Zone — Bhagamandala Slope Drill",
                "Simulated hillside slippage zone for operator workflow demonstration",
                12.392,
                75.535,
                None,
                "red",
                "DEMO",
                "DEMO DATA ONLY — Not an active emergency zone.",
                "Restricted",
                "State Operations Seed (DEMO)",
                1,
            ),
            (
                "Kodagu",
                "blocked_road",
                "DEMO Blocked Road — Sample Ghat Culvert",
                "Simulated road obstruction point on training map",
                12.404,
                75.612,
                None,
                "orange",
                "DEMO",
                "DEMO obstruction marker — verify local road status before travel.",
                "Blocked",
                "State Operations Seed (DEMO)",
                1,
            ),
            (
                "Kodagu",
                "safe_route",
                "DEMO Training Evacuation Route — Madikeri Bypass",
                "Sample evacuation corridor line for demonstration purposes",
                12.4244,
                75.7382,
                json.dumps([[12.408, 75.640], [12.418, 75.685], [12.4244, 75.7382]]),
                "green",
                "DEMO",
                "DEMO ROUTE — Operator must verify physical road safety before marking VERIFIED.",
                "Open",
                "State Operations Seed (DEMO)",
                1,
            ),
            (
                "Kodagu",
                "emergency_shelter",
                "DEMO Sample Relief Shelter — Madikeri Training Point",
                "Madikeri Town Training Reference Coordinate",
                12.429,
                75.744,
                None,
                "blue",
                "DEMO",
                "DEMO SHELTER MARKER — Replace with official DDMA verified camp before deployment.",
                None,
                "State Operations Seed (DEMO)",
                1,
            ),
            (
                "Bengaluru Urban",
                "assembly_point",
                "DEMO Assembly Point — Bengaluru Central Training Marker",
                "Sample Safe Assembly Reference (Bengaluru Urban)",
                12.976,
                77.592,
                None,
                "green",
                "DEMO",
                "DEMO MARKER — For map workflow demonstration.",
                "Open",
                "State Operations Seed (DEMO)",
                1,
            ),
            (
                "Mysuru",
                "relief_camp",
                "DEMO Relief Camp — Mysuru Training Marker",
                "Sample Relief Camp Reference (Mysuru)",
                12.305,
                76.645,
                None,
                "blue",
                "DEMO",
                "DEMO MARKER — Completed training shelter point.",
                None,
                "State Operations Seed (DEMO)",
                1,
            ),
            (
                "Dakshina Kannada",
                "flood_prone",
                "DEMO Flood-Prone Zone — Bantwal Lowland Sample",
                "Sample floodplain monitoring marker along Netravati corridor",
                12.891,
                75.035,
                None,
                "orange",
                "DEMO",
                "DEMO HIGH-RISK MARKER — Training exercise reference.",
                "Restricted",
                "State Operations Seed (DEMO)",
                1,
            ),
        ]
        cur.executemany(
            """
            INSERT INTO safe_map_features (
                district, feature_type, name, location_detail, latitude, longitude,
                route_coords_json, color_category, verification_status, capacity_or_notes,
                road_status, verified_by, is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [(*row, now_ist, now_ist) for row in demo_features],
        )

    # Seed one clearly labeled DEMO Recovery Report for the resolved Mysuru drill
    if cur.execute("SELECT COUNT(*) FROM recovery_reports").fetchone()[0] == 0:
        cur.execute(
            """
            INSERT INTO recovery_reports (
                report_code, district, incident_id, title,
                verified_affected_locations, relief_shelter_summary,
                pending_assistance_requests, road_infrastructure_status,
                recovery_activities, lessons_learned, generated_by, is_demo, created_at, updated_at
            ) VALUES (?, ?, 2, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                "DEMO-REC-2026-0001",
                "Mysuru",
                "[DEMO] Nanjangud Pre-Monsoon Response & Recovery Summary",
                "DEMO Zone: Nanjangud low-lying ward sample corridor (verified clear post-drill).",
                "DEMO Relief Camp training checkpoint closed; zero overnight evacuees required.",
                "None pending (all simulated assistance requests verified closed).",
                "Sample approach roads inspected and marked clear for routine movement.",
                "Stormwater drain inspection, assembly signage check, volunteer debriefing completed.",
                "Early assignment of district volunteer focal points speeds verification of low-lying road passability.",
                "State Operations Controller (DEMO)",
                now_ist,
                now_ist,
            ),
        )

    conn.commit()


def _serialize_incident(row: sqlite3.Row) -> Dict[str, Any]:
    d = dict(row)
    d["assigned_volunteer_ids"] = json.loads(d.pop("assigned_volunteer_ids_json", "[]") or "[]")
    d["people_assistance_verified"] = bool(d.get("people_assistance_verified"))
    d["is_demo"] = bool(d.get("is_demo"))
    return d


def _serialize_volunteer(row: sqlite3.Row) -> Dict[str, Any]:
    d = dict(row)
    d["is_active"] = bool(d.get("is_active"))
    d["is_demo"] = bool(d.get("is_demo"))
    d["location_sharing_enabled"] = bool(d.get("location_sharing_enabled"))
    return d


def _serialize_feature(row: sqlite3.Row) -> Dict[str, Any]:
    d = dict(row)
    raw_coords = d.pop("route_coords_json", None)
    d["route_coords"] = json.loads(raw_coords) if raw_coords else None
    d["is_demo"] = bool(d.get("is_demo"))
    return d


def _serialize_message(row: sqlite3.Row) -> Dict[str, Any]:
    d = dict(row)
    d["delivery_confirmed"] = bool(d.get("delivery_confirmed"))
    return d


def handle_ops_command(conn: sqlite3.Connection, cmd: str, payload: dict) -> Optional[Dict[str, Any]]:
    cur = conn.cursor()
    now_ist = now_ist_str()

    # 1. State Operator Full 31-District Overview
    if cmd == "ops_overview":
        statuses = {r["district"]: dict(r) for r in cur.execute("SELECT * FROM district_statuses ORDER BY district ASC").fetchall()}
        vol_rows = [_serialize_volunteer(r) for r in cur.execute("SELECT * FROM volunteers ORDER BY district ASC, id DESC").fetchall()]
        inc_rows = [_serialize_incident(r) for r in cur.execute("SELECT * FROM emergency_incidents ORDER BY id DESC").fetchall()]
        task_rows = [dict(r) for r in cur.execute("SELECT * FROM volunteer_tasks ORDER BY id DESC").fetchall()]
        msg_rows = [_serialize_message(r) for r in cur.execute("SELECT * FROM operations_messages ORDER BY id DESC LIMIT 100").fetchall()]

        district_summary = []
        for meta in KARNATAKA_DISTRICTS_META:
            name = meta["name"]
            st = statuses.get(name, {
                "district": name,
                "division": meta["division"],
                "headquarters": meta["hq"],
                "status": "Normal",
                "needs_additional_volunteers": 0,
                "additional_volunteers_needed": 0,
                "notes": "",
                "updated_by": "State EOC",
                "updated_at": now_ist,
            })
            d_vols = [v for v in vol_rows if v["district"] == name and v["is_active"]]
            d_incs = [i for i in inc_rows if i["district"] == name]
            active_incs = [i for i in d_incs if i["response_status"] != "Resolved"]
            d_tasks = [t for t in task_rows if t["district"] == name]
            district_summary.append({
                "district": name,
                "id": meta["id"],
                "division": meta["division"],
                "headquarters": meta["hq"],
                "lat": meta["lat"],
                "lng": meta["lng"],
                "status": st["status"],
                "needs_additional_volunteers": bool(st["needs_additional_volunteers"]),
                "additional_volunteers_needed": int(st["additional_volunteers_needed"] or 0),
                "notes": st.get("notes") or "",
                "updated_by": st.get("updated_by") or "State EOC",
                "updated_at": st.get("updated_at") or now_ist,
                "volunteer_count": len(d_vols),
                "available_volunteers": sum(1 for v in d_vols if v["availability_status"] == "Available"),
                "deployed_volunteers": sum(1 for v in d_vols if v["availability_status"] == "Deployed"),
                "active_incident_count": len(active_incs),
                "total_incident_count": len(d_incs),
                "pending_task_count": sum(1 for t in d_tasks if t["status"] != "Completed"),
            })

        return {
            "districts": district_summary,
            "totals": {
                "total_districts": len(district_summary),
                "emergency_districts": sum(1 for d in district_summary if d["status"] in ("Emergency", "Response in Progress")),
                "alert_districts": sum(1 for d in district_summary if d["status"] == "Alert"),
                "needing_volunteers_districts": sum(1 for d in district_summary if d["needs_additional_volunteers"]),
                "active_volunteers": sum(1 for v in vol_rows if v["is_active"]),
                "active_incidents": sum(1 for i in inc_rows if i["response_status"] != "Resolved"),
                "resolved_incidents": sum(1 for i in inc_rows if i["response_status"] == "Resolved"),
                "open_tasks": sum(1 for t in task_rows if t["status"] != "Completed"),
            },
            "volunteers": vol_rows,
            "incidents": inc_rows,
            "tasks": task_rows,
            "messages": msg_rows,
        }

    # 2. Update District Status (State Operator)
    if cmd == "ops_district_status_update":
        district = resolve_district_name(payload.get("district"))
        status = str(payload.get("status", "Normal")).strip()
        if not district:
            return {"error": "Invalid Karnataka district.", "status_code": 400}
        if status not in VALID_DISTRICT_STATUSES:
            return {"error": f"Status must be one of {sorted(VALID_DISTRICT_STATUSES)}.", "status_code": 400}
        needs_more = 1 if payload.get("needs_additional_volunteers") else 0
        needed_count = max(0, int(payload.get("additional_volunteers_needed") or 0))
        notes = str(payload.get("notes") or "")[:500]
        actor = str(payload.get("actor", "State Operator"))[:120]

        cur.execute(
            """
            UPDATE district_statuses
            SET status = ?, needs_additional_volunteers = ?, additional_volunteers_needed = ?,
                notes = ?, updated_by = ?, updated_at = ?
            WHERE district = ?
            """,
            (status, needs_more, needed_count, notes, actor, now_ist, district),
        )
        conn.commit()
        row = cur.execute("SELECT * FROM district_statuses WHERE district = ?", (district,)).fetchone()
        res = dict(row)
        res["needs_additional_volunteers"] = bool(res["needs_additional_volunteers"])
        return {"district_status": res}

    # 3. Volunteers List / Create / Update / Assign
    if cmd == "ops_volunteers_list":
        district = resolve_district_name(payload.get("district")) if payload.get("district") else None
        if payload.get("district") and not district:
            return {"error": "Unknown Karnataka district.", "status_code": 400}
        if district:
            rows = cur.execute("SELECT * FROM volunteers WHERE district = ? ORDER BY is_active DESC, id DESC", (district,)).fetchall()
        else:
            rows = cur.execute("SELECT * FROM volunteers ORDER BY is_active DESC, district ASC, id DESC").fetchall()
        assignments = [dict(a) for a in cur.execute("SELECT * FROM volunteer_assignments ORDER BY id DESC LIMIT 100").fetchall()]
        return {"volunteers": [_serialize_volunteer(r) for r in rows], "assignments": assignments}

    if cmd == "ops_volunteers_create":
        district = resolve_district_name(payload.get("district"))
        full_name = str(payload.get("full_name", "")).strip()[:120]
        assigned_area = str(payload.get("assigned_area", "")).strip()[:160]
        phone = str(payload.get("phone", "")).strip()[:60]
        emergency_contact = str(payload.get("emergency_contact", "")).strip()[:60]
        skills = str(payload.get("skills_training", "")).strip()[:240]
        availability = str(payload.get("availability_status", "Available")).strip()
        current_assignment = str(payload.get("current_assignment", "")).strip()[:200] or f"Assigned to {district} EOC"
        is_demo = 1 if payload.get("is_demo") else 0

        if not district or len(full_name) < 2 or not assigned_area or not phone or not emergency_contact or not skills:
            return {"error": "District, full name, assigned area, phone, emergency contact, and skills/training are required.", "status_code": 400}
        if availability not in VALID_AVAILABILITY:
            availability = "Available"

        next_num = cur.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM volunteers").fetchone()[0]
        meta = DISTRICT_META_BY_NAME[district]
        prefix = "DEMO-VOL" if is_demo else "KDI-VOL"
        vol_code = f"{prefix}-{meta['id'][:4].upper()}-{next_num:03d}"

        cur.execute(
            """
            INSERT INTO volunteers (
                volunteer_code, full_name, district, assigned_area, phone, emergency_contact,
                skills_training, availability_status, current_assignment,
                is_active, is_demo, location_sharing_enabled, shared_lat, shared_lng,
                user_email, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 0, ?, ?, ?, ?, ?)
            """,
            (
                vol_code, full_name, district, assigned_area, phone, emergency_contact,
                skills, availability, current_assignment, is_demo,
                meta["lat"], meta["lng"], f"volunteer.{meta['id']}@karnataka-disaster.gov.in",
                now_ist, now_ist,
            ),
        )
        new_id = cur.lastrowid
        cur.execute(
            """
            INSERT INTO volunteer_assignments (volunteer_id, district, assigned_area, assignment_role, status, assigned_by, notes, assigned_at)
            VALUES (?, ?, ?, ?, 'Active', ?, ?, ?)
            """,
            (new_id, district, assigned_area, current_assignment, str(payload.get("actor", "State Operator")), "Initial district registration and assignment", now_ist),
        )
        conn.commit()
        return {"volunteer": _serialize_volunteer(cur.execute("SELECT * FROM volunteers WHERE id = ?", (new_id,)).fetchone())}

    if cmd == "ops_volunteers_update":
        vol_id = int(payload.get("id", 0))
        row = cur.execute("SELECT * FROM volunteers WHERE id = ?", (vol_id,)).fetchone()
        if not row:
            return {"error": "Volunteer record not found.", "status_code": 404}

        new_district = resolve_district_name(payload.get("district")) if payload.get("district") else row["district"]
        if not new_district:
            return {"error": "Invalid target district.", "status_code": 400}

        full_name = str(payload.get("full_name", row["full_name"])).strip()[:120]
        assigned_area = str(payload.get("assigned_area", row["assigned_area"])).strip()[:160]
        phone = str(payload.get("phone", row["phone"])).strip()[:60]
        emergency_contact = str(payload.get("emergency_contact", row["emergency_contact"])).strip()[:60]
        skills = str(payload.get("skills_training", row["skills_training"])).strip()[:240]
        availability = str(payload.get("availability_status", row["availability_status"])).strip()
        if availability not in VALID_AVAILABILITY:
            availability = row["availability_status"]
        current_assignment = str(payload.get("current_assignment", row["current_assignment"])).strip()[:200]
        is_active = int(bool(payload["is_active"])) if "is_active" in payload else row["is_active"]
        if is_active == 0:
            availability = "Inactive"

        loc_sharing = int(bool(payload["location_sharing_enabled"])) if "location_sharing_enabled" in payload else row["location_sharing_enabled"]
        shared_lat = float(payload["shared_lat"]) if payload.get("shared_lat") is not None else row["shared_lat"]
        shared_lng = float(payload["shared_lng"]) if payload.get("shared_lng") is not None else row["shared_lng"]

        cur.execute(
            """
            UPDATE volunteers
            SET full_name = ?, district = ?, assigned_area = ?, phone = ?, emergency_contact = ?,
                skills_training = ?, availability_status = ?, current_assignment = ?,
                is_active = ?, location_sharing_enabled = ?, shared_lat = ?, shared_lng = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                full_name, new_district, assigned_area, phone, emergency_contact,
                skills, availability, current_assignment, is_active, loc_sharing, shared_lat, shared_lng, now_ist, vol_id,
            ),
        )
        if new_district != row["district"] or assigned_area != row["assigned_area"] or current_assignment != row["current_assignment"]:
            cur.execute(
                """
                INSERT INTO volunteer_assignments (volunteer_id, district, assigned_area, assignment_role, status, assigned_by, notes, assigned_at)
                VALUES (?, ?, ?, ?, 'Active', ?, ?, ?)
                """,
                (vol_id, new_district, assigned_area, current_assignment, str(payload.get("actor", "State Operator")), "Updated district/area assignment", now_ist),
            )
        conn.commit()
        return {"volunteer": _serialize_volunteer(cur.execute("SELECT * FROM volunteers WHERE id = ?", (vol_id,)).fetchone())}

    # 4. Incidents & 10-Step Workflow
    if cmd == "ops_incidents_list":
        district = resolve_district_name(payload.get("district")) if payload.get("district") else None
        if payload.get("district") and not district:
            return {"error": "Invalid district filter.", "status_code": 400}
        if district:
            rows = cur.execute("SELECT * FROM emergency_incidents WHERE district = ? ORDER BY id DESC", (district,)).fetchall()
        else:
            rows = cur.execute("SELECT * FROM emergency_incidents ORDER BY id DESC").fetchall()

        incidents = [_serialize_incident(r) for r in rows]
        for inc in incidents:
            updates = cur.execute(
                "SELECT * FROM incident_updates WHERE incident_id = ? ORDER BY id ASC",
                (inc["id"],),
            ).fetchall()
            inc["updates"] = [dict(u) for u in updates]
        return {"incidents": incidents}

    if cmd == "ops_incidents_create":
        district = resolve_district_name(payload.get("district"))
        disaster_type = str(payload.get("disaster_type", "Flood")).strip()[:60]
        location_detail = str(payload.get("location_detail", "")).strip()[:220]
        description = str(payload.get("description", "")).strip()[:1000]
        severity = str(payload.get("severity", "Moderate")).strip()
        if severity not in VALID_SEVERITIES:
            severity = "Moderate"
        reported_by = str(payload.get("reported_by", "Field Reporter")).strip()[:120]
        reporter_role = str(payload.get("reporter_role", "District Volunteer")).strip()[:60]
        is_demo = 1 if payload.get("is_demo") else 0

        if not district or not location_detail or len(description) < 5:
            return {"error": "District, location details, and incident description are required.", "status_code": 400}

        meta = DISTRICT_META_BY_NAME[district]
        lat = float(payload["latitude"]) if payload.get("latitude") not in (None, "") else meta["lat"]
        lng = float(payload["longitude"]) if payload.get("longitude") not in (None, "") else meta["lng"]

        photo_url = payload.get("photo_data_url")
        if photo_url:
            photo_str = str(photo_url).strip()
            if not (photo_str.startswith("data:image/jpeg;base64,") or photo_str.startswith("data:image/png;base64,") or photo_str.startswith("data:image/webp;base64,")):
                return {"error": "Only PNG, JPEG, or WebP photograph uploads are allowed.", "status_code": 400}
            if len(photo_str) > 900000:
                return {"error": "Uploaded photograph exceeds maximum allowed size.", "status_code": 400}
        else:
            photo_str = None

        people_raw = payload.get("people_needing_assistance")
        people_count = max(0, int(people_raw)) if people_raw not in (None, "") else None

        auto_verify = reporter_role in ("State Operator", "Administrator")
        verification_status = "Verified" if auto_verify else "Pending Verification"
        response_status = "Verified" if auto_verify else "Reported"
        workflow_step = 2 if auto_verify else 1

        next_num = cur.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM emergency_incidents").fetchone()[0]
        code_prefix = "DEMO-INC" if is_demo else "INC"
        inc_code = f"{code_prefix}-2026-{next_num:04d}"

        cur.execute(
            """
            INSERT INTO emergency_incidents (
                incident_code, disaster_type, district, location_detail, latitude, longitude,
                occurred_at, description, severity, reported_by, reporter_role,
                verification_status, verified_by, assigned_volunteer_ids_json,
                people_needing_assistance, people_assistance_verified,
                response_status, workflow_step, photo_data_url, photo_caption,
                is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                inc_code, disaster_type, district, location_detail, lat, lng,
                str(payload.get("occurred_at") or now_ist)[:80],
                description, severity, reported_by, reporter_role,
                verification_status, reported_by if auto_verify else None,
                people_count, 1 if (auto_verify and people_count is not None) else 0,
                response_status, workflow_step, photo_str,
                str(payload.get("photo_caption") or "")[:180] or None,
                is_demo, now_ist, now_ist,
            ),
        )
        new_id = cur.lastrowid
        cur.execute(
            """
            INSERT INTO incident_updates (incident_id, workflow_step, action, status_snapshot, actor_name, actor_role, notes, created_at)
            VALUES (?, ?, 'INCIDENT_REPORTED', ?, ?, ?, ?, ?)
            """,
            (new_id, workflow_step, response_status, reported_by, reporter_role, f"Reported {disaster_type} ({severity}) at {location_detail}.", now_ist),
        )
        # Update district posture if State Operator creates Verified High/Severe incident
        if auto_verify and severity in ("High", "Severe"):
            cur.execute(
                "UPDATE district_statuses SET status = 'Emergency', updated_by = ?, updated_at = ? WHERE district = ?",
                (reported_by, now_ist, district),
            )
        conn.commit()
        created = _serialize_incident(cur.execute("SELECT * FROM emergency_incidents WHERE id = ?", (new_id,)).fetchone())
        created["updates"] = [dict(u) for u in cur.execute("SELECT * FROM incident_updates WHERE incident_id = ? ORDER BY id ASC", (new_id,)).fetchall()]
        return {"incident": created}

    if cmd == "ops_incidents_update":
        inc_id = int(payload.get("id", 0))
        row = cur.execute("SELECT * FROM emergency_incidents WHERE id = ?", (inc_id,)).fetchone()
        if not row:
            return {"error": "Incident not found.", "status_code": 404}

        actor_name = str(payload.get("actor_name", "Officer"))[:120]
        actor_role = str(payload.get("actor_role", "State Operator"))[:60]
        note = str(payload.get("note") or "").strip()[:600]

        verification_status = payload.get("verification_status", row["verification_status"])
        verified_by = row["verified_by"]
        if verification_status == "Verified" and row["verification_status"] != "Verified":
            verified_by = actor_name

        response_status = payload.get("response_status", row["response_status"])
        if response_status not in VALID_RESPONSE_STATUSES:
            response_status = row["response_status"]

        workflow_step = int(payload.get("workflow_step") or row["workflow_step"])
        workflow_step = max(1, min(10, workflow_step))

        severity = payload.get("severity", row["severity"])
        if severity not in VALID_SEVERITIES:
            severity = row["severity"]

        assigned_vols = payload.get("assigned_volunteer_ids")
        if isinstance(assigned_vols, list):
            assigned_json = json.dumps([int(v) for v in assigned_vols])
            for vid in assigned_vols:
                cur.execute(
                    "UPDATE volunteers SET availability_status = 'Deployed', current_assignment = ?, updated_at = ? WHERE id = ? AND is_active = 1",
                    (f"{row['incident_code']} ({row['district']})", now_ist, int(vid)),
                )
        else:
            assigned_json = row["assigned_volunteer_ids_json"]

        people_count = row["people_needing_assistance"]
        people_verified = row["people_assistance_verified"]
        if payload.get("people_needing_assistance") not in (None, ""):
            people_count = max(0, int(payload["people_needing_assistance"]))
        if "people_assistance_verified" in payload:
            people_verified = 1 if payload["people_assistance_verified"] else 0

        resolved_at = row["resolved_at"]
        if response_status == "Resolved":
            workflow_step = 10
            resolved_at = now_ist
            cur.execute(
                "UPDATE district_statuses SET status = 'Resolved', updated_by = ?, updated_at = ? WHERE district = ?",
                (actor_name, now_ist, row["district"]),
            )
        elif verification_status == "Verified" and response_status in ("Volunteers Assigned", "Assessment Underway", "Evacuation & Relief"):
            cur.execute(
                "UPDATE district_statuses SET status = 'Response in Progress', updated_by = ?, updated_at = ? WHERE district = ?",
                (actor_name, now_ist, row["district"]),
            )

        cur.execute(
            """
            UPDATE emergency_incidents
            SET verification_status = ?, verified_by = ?, assigned_volunteer_ids_json = ?,
                people_needing_assistance = ?, people_assistance_verified = ?,
                severity = ?, response_status = ?, workflow_step = ?,
                updated_at = ?, resolved_at = ?
            WHERE id = ?
            """,
            (
                verification_status, verified_by, assigned_json,
                people_count, people_verified, severity, response_status, workflow_step,
                now_ist, resolved_at, inc_id,
            ),
        )
        cur.execute(
            """
            INSERT INTO incident_updates (incident_id, workflow_step, action, status_snapshot, actor_name, actor_role, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                inc_id,
                workflow_step,
                str(payload.get("action") or "STATUS_UPDATED")[:60],
                response_status,
                actor_name,
                actor_role,
                note or f"Workflow Step {workflow_step}: Status updated to {response_status} ({verification_status}).",
                now_ist,
            ),
        )
        conn.commit()
        updated = _serialize_incident(cur.execute("SELECT * FROM emergency_incidents WHERE id = ?", (inc_id,)).fetchone())
        updated["updates"] = [dict(u) for u in cur.execute("SELECT * FROM incident_updates WHERE incident_id = ? ORDER BY id ASC", (inc_id,)).fetchall()]
        return {"incident": updated}

    # 5. Tasks
    if cmd == "ops_tasks_list":
        district = resolve_district_name(payload.get("district")) if payload.get("district") else None
        if district:
            rows = cur.execute("SELECT * FROM volunteer_tasks WHERE district = ? ORDER BY id DESC", (district,)).fetchall()
        else:
            rows = cur.execute("SELECT * FROM volunteer_tasks ORDER BY id DESC").fetchall()
        return {"tasks": [dict(r) for r in rows]}

    if cmd == "ops_tasks_create":
        district = resolve_district_name(payload.get("district"))
        title = str(payload.get("title", "")).strip()[:180]
        description = str(payload.get("description", "")).strip()[:800]
        priority = str(payload.get("priority", "Normal")).strip()
        if priority not in ("Normal", "High", "Urgent"):
            priority = "Normal"
        if not district or not title or not description:
            return {"error": "District, task title, and instructions are required.", "status_code": 400}

        inc_id = int(payload["incident_id"]) if payload.get("incident_id") else None
        vol_id = int(payload["assigned_volunteer_id"]) if payload.get("assigned_volunteer_id") else None
        next_num = cur.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM volunteer_tasks").fetchone()[0]
        task_code = f"TSK-2026-{next_num:04d}"

        cur.execute(
            """
            INSERT INTO volunteer_tasks (
                task_code, district, incident_id, assigned_volunteer_id, title, description,
                priority, status, assigned_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?)
            """,
            (task_code, district, inc_id, vol_id, title, description, priority, str(payload.get("actor", "State Operator")), now_ist, now_ist),
        )
        new_id = cur.lastrowid
        conn.commit()
        return {"task": dict(cur.execute("SELECT * FROM volunteer_tasks WHERE id = ?", (new_id,)).fetchone())}

    if cmd == "ops_tasks_update":
        task_id = int(payload.get("id", 0))
        row = cur.execute("SELECT * FROM volunteer_tasks WHERE id = ?", (task_id,)).fetchone()
        if not row:
            return {"error": "Task not found.", "status_code": 404}
        status = str(payload.get("status", row["status"])).strip()
        if status not in ("Pending", "In Progress", "Completed"):
            status = row["status"]
        notes = str(payload.get("completion_notes", row["completion_notes"] or "")).strip()[:600]
        completed_at = now_ist if status == "Completed" else row["completed_at"]
        cur.execute(
            "UPDATE volunteer_tasks SET status = ?, completion_notes = ?, updated_at = ?, completed_at = ? WHERE id = ?",
            (status, notes, now_ist, completed_at, task_id),
        )
        conn.commit()
        return {"task": dict(cur.execute("SELECT * FROM volunteer_tasks WHERE id = ?", (task_id,)).fetchone())}

    # 6. Communications
    if cmd == "ops_messages_list":
        district = resolve_district_name(payload.get("district")) if payload.get("district") else None
        if district:
            rows = cur.execute(
                "SELECT * FROM operations_messages WHERE district = ? OR recipient_scope = 'All Districts Broadcast' ORDER BY id DESC LIMIT 100",
                (district,),
            ).fetchall()
        else:
            rows = cur.execute("SELECT * FROM operations_messages ORDER BY id DESC LIMIT 150").fetchall()
        return {"messages": [_serialize_message(r) for r in rows]}

    if cmd == "ops_messages_create":
        district = resolve_district_name(payload.get("district")) if payload.get("district") != "All Districts" else "All Districts"
        if not district:
            return {"error": "Valid Karnataka district required.", "status_code": 400}
        subject = str(payload.get("subject", "")).strip()[:180]
        body = str(payload.get("body", "")).strip()[:1200]
        if not subject or not body:
            return {"error": "Message subject and content are required.", "status_code": 400}
        sender_name = str(payload.get("sender_name", "Officer"))[:120]
        sender_role = str(payload.get("sender_role", "State Operator"))[:60]
        recipient_scope = str(payload.get("recipient_scope", "District Volunteers"))[:80]
        message_type = str(payload.get("message_type", "Emergency Instruction"))[:60]
        inc_id = int(payload["incident_id"]) if payload.get("incident_id") else None

        cur.execute(
            """
            INSERT INTO operations_messages (
                district, sender_name, sender_role, recipient_scope, message_type,
                subject, body, incident_id, delivery_confirmed, delivery_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'Confirmed in Operations DB', ?)
            """,
            (district, sender_name, sender_role, recipient_scope, message_type, subject, body, inc_id, now_ist),
        )
        new_id = cur.lastrowid
        conn.commit()
        return {"message": _serialize_message(cur.execute("SELECT * FROM operations_messages WHERE id = ?", (new_id,)).fetchone())}

    if cmd == "ops_messages_ack":
        msg_id = int(payload.get("id", 0))
        row = cur.execute("SELECT * FROM operations_messages WHERE id = ?", (msg_id,)).fetchone()
        if not row:
            return {"error": "Message not found.", "status_code": 404}
        ack_type = str(payload.get("action", "ack"))
        actor = str(payload.get("actor", "Officer"))[:120]
        read_at = row["read_at"] or now_ist
        acked_at = now_ist if ack_type == "ack" else row["acknowledged_at"]
        acked_by = actor if ack_type == "ack" else row["acknowledged_by"]
        cur.execute(
            "UPDATE operations_messages SET read_at = ?, acknowledged_at = ?, acknowledged_by = ? WHERE id = ?",
            (read_at, acked_at, acked_by, msg_id),
        )
        conn.commit()
        return {"message": _serialize_message(cur.execute("SELECT * FROM operations_messages WHERE id = ?", (msg_id,)).fetchone())}

    # 7. Karnataka Safe Map Features
    if cmd == "safe_map_list":
        district = resolve_district_name(payload.get("district")) if payload.get("district") and payload.get("district") != "All districts" else None
        include_unverified = bool(payload.get("include_unverified", False))
        sql = "SELECT * FROM safe_map_features WHERE 1=1"
        params: List[Any] = []
        if district:
            sql += " AND district = ?"
            params.append(district)
        if not include_unverified:
            sql += " AND verification_status IN ('VERIFIED', 'DEMO')"
        sql += " ORDER BY id DESC"
        rows = cur.execute(sql, params).fetchall()
        features = [_serialize_feature(r) for r in rows]

        # Only include volunteer positions when location_sharing_enabled is explicitly TRUE and viewer is NOT public
        volunteer_pins = []
        if payload.get("include_volunteer_locations"):
            v_sql = "SELECT id, volunteer_code, full_name, district, assigned_area, availability_status, shared_lat, shared_lng, is_demo FROM volunteers WHERE is_active = 1 AND location_sharing_enabled = 1 AND shared_lat IS NOT NULL AND shared_lng IS NOT NULL"
            v_params: List[Any] = []
            if district:
                v_sql += " AND district = ?"
                v_params.append(district)
            v_rows = cur.execute(v_sql, v_params).fetchall()
            volunteer_pins = [dict(v) for v in v_rows]

        return {"features": features, "volunteer_locations": volunteer_pins}

    if cmd == "safe_map_create":
        district = resolve_district_name(payload.get("district"))
        feature_type = str(payload.get("feature_type", "")).strip()
        name = str(payload.get("name", "")).strip()[:160]
        location_detail = str(payload.get("location_detail", "")).strip()[:220]
        if not district or feature_type not in VALID_FEATURE_TYPES or not name or not location_detail:
            return {"error": "Valid district, feature type, name, and location details are required.", "status_code": 400}

        meta = DISTRICT_META_BY_NAME[district]
        lat = float(payload["latitude"]) if payload.get("latitude") not in (None, "") else meta["lat"]
        lng = float(payload["longitude"]) if payload.get("longitude") not in (None, "") else meta["lng"]

        # Map semantic legend colors strictly to category rules
        color_by_type = {
            "affected_area": "red",
            "flood_prone": "orange",
            "blocked_road": "orange",
            "safe_route": "green",
            "assembly_point": "green",
            "hospital": "blue",
            "emergency_shelter": "blue",
            "relief_camp": "blue",
            "fire_emergency": "blue",
        }
        color_cat = color_by_type[feature_type]

        # CRITICAL SAFETY RULE: Never automatically label a road/place as VERIFIED without explicit operator confirmation
        explicit_verified = bool(payload.get("explicit_verified", False))
        requested_status = str(payload.get("verification_status", "UNVERIFIED_REPORT")).upper()
        if requested_status == "VERIFIED" and not explicit_verified:
            return {"error": "Explicit officer verification confirmation is required before labeling any route or shelter as VERIFIED.", "status_code": 400}
        if requested_status not in ("VERIFIED", "UNVERIFIED_REPORT", "DEMO"):
            requested_status = "UNVERIFIED_REPORT"

        def parse_bed_count(key: str):
            raw_value = payload.get(key)
            if raw_value in (None, ""):
                return None
            try:
                value = int(raw_value)
            except (TypeError, ValueError):
                raise ValueError(f"{key.replace('_', ' ').capitalize()} must be a whole number.")
            if value < 0:
                raise ValueError(f"{key.replace('_', ' ').capitalize()} cannot be negative.")
            if isinstance(raw_value, float) and not raw_value.is_integer():
                raise ValueError(f"{key.replace('_', ' ').capitalize()} must be a whole number.")
            return value

        try:
            available_beds = parse_bed_count("available_beds")
            total_beds = parse_bed_count("total_beds")
        except ValueError as exc:
            return {"error": str(exc), "status_code": 400}
        bed_data_source = str(payload.get("bed_data_source") or "").strip()[:250] or None
        emergency_contact = str(payload.get("emergency_contact") or "").strip()[:80] or None
        if available_beds is not None or total_beds is not None:
            if feature_type != "hospital":
                return {"error": "Bed counts can only be recorded for hospital features.", "status_code": 400}
            if requested_status != "VERIFIED" or not bed_data_source:
                return {"error": "Bed counts require a VERIFIED hospital and a recorded bed data source.", "status_code": 400}
            if available_beds is not None and total_beds is not None and available_beds > total_beds:
                return {"error": "Available beds cannot exceed total beds.", "status_code": 400}
        beds_verified_at = now_ist if available_beds is not None or total_beds is not None else None

        route_coords = payload.get("route_coords")
        route_json = json.dumps(route_coords) if isinstance(route_coords, list) and len(route_coords) >= 2 else None
        is_demo = 1 if requested_status == "DEMO" or payload.get("is_demo") else 0
        actor = str(payload.get("actor", "State Operator"))[:120]

        cur.execute(
            """
            INSERT INTO safe_map_features (
                district, feature_type, name, location_detail, latitude, longitude,
                route_coords_json, color_category, verification_status, capacity_or_notes,
                road_status, verified_by, available_beds, total_beds, beds_verified_at,
                bed_data_source, emergency_contact, is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                district, feature_type, name, location_detail, lat, lng,
                route_json, color_cat, requested_status,
                str(payload.get("capacity_or_notes") or "")[:400],
                str(payload.get("road_status") or "")[:40] or None,
                actor if requested_status == "VERIFIED" else None,
                available_beds, total_beds, beds_verified_at, bed_data_source,
                emergency_contact,
                is_demo, now_ist, now_ist,
            ),
        )
        new_id = cur.lastrowid
        conn.commit()
        return {"feature": _serialize_feature(cur.execute("SELECT * FROM safe_map_features WHERE id = ?", (new_id,)).fetchone())}

    if cmd == "safe_map_update":
        fid = int(payload.get("id", 0))
        row = cur.execute("SELECT * FROM safe_map_features WHERE id = ?", (fid,)).fetchone()
        if not row:
            return {"error": "Map feature not found.", "status_code": 404}
        ver_status = str(payload.get("verification_status", row["verification_status"])).upper()
        if ver_status == "VERIFIED" and row["verification_status"] != "VERIFIED" and not payload.get("explicit_verified"):
            return {"error": "Explicit officer verification confirmation required to mark VERIFIED.", "status_code": 400}
        road_status = payload.get("road_status", row["road_status"])
        notes = str(payload.get("capacity_or_notes", row["capacity_or_notes"] or ""))[:400]
        actor = str(payload.get("actor", "State Operator"))[:120]
        verified_by = actor if ver_status == "VERIFIED" else row["verified_by"]
        def update_bed_count(key: str):
            if key not in payload:
                return row[key]
            raw_value = payload.get(key)
            if raw_value in (None, ""):
                return None
            if isinstance(raw_value, bool):
                raise ValueError(f"{key.replace('_', ' ').capitalize()} must be a whole number.")
            try:
                value = int(raw_value)
            except (TypeError, ValueError):
                raise ValueError(f"{key.replace('_', ' ').capitalize()} must be a whole number.")
            if isinstance(raw_value, float) and not raw_value.is_integer():
                raise ValueError(f"{key.replace('_', ' ').capitalize()} must be a whole number.")
            if value < 0:
                raise ValueError(f"{key.replace('_', ' ').capitalize()} cannot be negative.")
            return value

        try:
            available_beds = update_bed_count("available_beds")
            total_beds = update_bed_count("total_beds")
        except ValueError as exc:
            return {"error": str(exc), "status_code": 400}
        bed_data_source = (
            str(payload.get("bed_data_source") or "").strip()[:250] or None
            if "bed_data_source" in payload
            else row["bed_data_source"]
        )
        emergency_contact = (
            str(payload.get("emergency_contact") or "").strip()[:80] or None
            if "emergency_contact" in payload
            else row["emergency_contact"]
        )
        bed_fields_changed = any(
            key in payload
            for key in ("available_beds", "total_beds", "bed_data_source")
        )
        contact_changed = "emergency_contact" in payload
        if bed_fields_changed:
            if row["feature_type"] != "hospital" or ver_status != "VERIFIED":
                return {"error": "Bed data can only be updated for a VERIFIED hospital.", "status_code": 400}
            if not payload.get("explicit_verified") or (
                (available_beds is not None or total_beds is not None) and not bed_data_source
            ):
                return {"error": "Updating bed data requires explicit verification and a data source.", "status_code": 400}
            if available_beds is not None and total_beds is not None and available_beds > total_beds:
                return {"error": "Available beds cannot exceed total beds.", "status_code": 400}
        if contact_changed and emergency_contact and (
            row["feature_type"] != "hospital" or ver_status != "VERIFIED" or not payload.get("explicit_verified")
        ):
            return {"error": "An emergency contact can only be updated for a VERIFIED hospital with explicit verification.", "status_code": 400}
        beds_verified_at = (
            now_ist if bed_fields_changed and (available_beds is not None or total_beds is not None)
            else None if bed_fields_changed
            else row["beds_verified_at"]
        )
        cur.execute(
            """
            UPDATE safe_map_features
            SET verification_status = ?, road_status = ?, capacity_or_notes = ?, verified_by = ?,
                available_beds = ?, total_beds = ?, beds_verified_at = ?, bed_data_source = ?,
                emergency_contact = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                ver_status, road_status, notes, verified_by, available_beds, total_beds,
                beds_verified_at, bed_data_source, emergency_contact, now_ist, fid,
            ),
        )
        conn.commit()
        return {"feature": _serialize_feature(cur.execute("SELECT * FROM safe_map_features WHERE id = ?", (fid,)).fetchone())}

    if cmd == "safe_map_delete":
        fid = int(payload.get("id", 0))
        cur.execute("DELETE FROM safe_map_features WHERE id = ?", (fid,))
        conn.commit()
        return {"deleted": True, "id": fid}

    # 8. District Volunteer Scoped Dashboard
    if cmd == "ops_volunteer_dashboard":
        district = resolve_district_name(payload.get("district"))
        if not district:
            return {"error": "Valid Karnataka district required.", "status_code": 400}
        meta = DISTRICT_META_BY_NAME[district]
        st_row = cur.execute("SELECT * FROM district_statuses WHERE district = ?", (district,)).fetchone()
        vols = [_serialize_volunteer(r) for r in cur.execute("SELECT * FROM volunteers WHERE district = ? AND is_active = 1 ORDER BY id DESC", (district,)).fetchall()]
        incs = [_serialize_incident(r) for r in cur.execute("SELECT * FROM emergency_incidents WHERE district = ? ORDER BY id DESC", (district,)).fetchall()]
        for inc in incs:
            inc["updates"] = [dict(u) for u in cur.execute("SELECT * FROM incident_updates WHERE incident_id = ? ORDER BY id ASC", (inc["id"],)).fetchall()]
        tasks = [dict(r) for r in cur.execute("SELECT * FROM volunteer_tasks WHERE district = ? ORDER BY id DESC", (district,)).fetchall()]
        msgs = [_serialize_message(r) for r in cur.execute("SELECT * FROM operations_messages WHERE district = ? OR recipient_scope = 'All Districts Broadcast' ORDER BY id DESC LIMIT 100", (district,)).fetchall()]
        alerts = [dict(r) for r in cur.execute("SELECT * FROM alerts WHERE district = ? ORDER BY id DESC LIMIT 25", (district,)).fetchall()]
        for a in alerts:
            a["is_simulated_test"] = bool(a["is_simulated_test"])
        safe_features = [_serialize_feature(r) for r in cur.execute("SELECT * FROM safe_map_features WHERE district = ? ORDER BY id DESC", (district,)).fetchall()]

        return {
            "district": district,
            "district_meta": meta,
            "district_status": dict(st_row) if st_row else {"district": district, "status": "Normal"},
            "volunteers": vols,
            "incidents": incs,
            "tasks": tasks,
            "messages": msgs,
            "alerts": alerts,
            "safe_features": safe_features,
        }

    # 9. After-Disaster Recovery & Reports
    if cmd == "ops_recovery_list":
        district = resolve_district_name(payload.get("district")) if payload.get("district") and payload.get("district") != "All districts" else None
        if district:
            reports = [dict(r) for r in cur.execute("SELECT * FROM recovery_reports WHERE district = ? ORDER BY id DESC", (district,)).fetchall()]
            resolved_incs = [_serialize_incident(r) for r in cur.execute("SELECT * FROM emergency_incidents WHERE district = ? AND response_status = 'Resolved' ORDER BY id DESC", (district,)).fetchall()]
            completed_tasks = [dict(r) for r in cur.execute("SELECT * FROM volunteer_tasks WHERE district = ? AND status = 'Completed' ORDER BY id DESC", (district,)).fetchall()]
            shelters = [_serialize_feature(r) for r in cur.execute("SELECT * FROM safe_map_features WHERE district = ? AND feature_type IN ('emergency_shelter', 'relief_camp', 'hospital', 'blocked_road', 'safe_route') ORDER BY id DESC", (district,)).fetchall()]
        else:
            reports = [dict(r) for r in cur.execute("SELECT * FROM recovery_reports ORDER BY id DESC").fetchall()]
            resolved_incs = [_serialize_incident(r) for r in cur.execute("SELECT * FROM emergency_incidents WHERE response_status = 'Resolved' ORDER BY id DESC").fetchall()]
            completed_tasks = [dict(r) for r in cur.execute("SELECT * FROM volunteer_tasks WHERE status = 'Completed' ORDER BY id DESC").fetchall()]
            shelters = [_serialize_feature(r) for r in cur.execute("SELECT * FROM safe_map_features WHERE feature_type IN ('emergency_shelter', 'relief_camp', 'hospital', 'blocked_road', 'safe_route') ORDER BY id DESC").fetchall()]
        for rep in reports:
            rep["is_demo"] = bool(rep.get("is_demo"))
        return {
            "reports": reports,
            "resolved_incidents": resolved_incs,
            "completed_tasks": completed_tasks,
            "infrastructure_and_shelters": shelters,
        }

    if cmd == "ops_recovery_create":
        district = resolve_district_name(payload.get("district"))
        title = str(payload.get("title", "")).strip()[:200]
        if not district or not title:
            return {"error": "Valid Karnataka district and report title are required.", "status_code": 400}
        next_num = cur.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM recovery_reports").fetchone()[0]
        is_demo = 1 if payload.get("is_demo") else 0
        code = f"{'DEMO-REC' if is_demo else 'REC'}-2026-{next_num:04d}"
        inc_id = int(payload["incident_id"]) if payload.get("incident_id") else None
        cur.execute(
            """
            INSERT INTO recovery_reports (
                report_code, district, incident_id, title,
                verified_affected_locations, relief_shelter_summary,
                pending_assistance_requests, road_infrastructure_status,
                recovery_activities, lessons_learned, generated_by, is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                code,
                district,
                inc_id,
                title,
                str(payload.get("verified_affected_locations") or "No unverified entries listed")[:800],
                str(payload.get("relief_shelter_summary") or "Pending shelter audit")[:800],
                str(payload.get("pending_assistance_requests") or "None pending")[:600],
                str(payload.get("road_infrastructure_status") or "Routine clearance inspection")[:600],
                str(payload.get("recovery_activities") or "Post-incident assessment logged")[:800],
                str(payload.get("lessons_learned") or "Pending debrief")[:800],
                str(payload.get("actor", "State Operator"))[:120],
                is_demo,
                now_ist,
                now_ist,
            ),
        )
        new_id = cur.lastrowid
        conn.commit()
        rep = dict(cur.execute("SELECT * FROM recovery_reports WHERE id = ?", (new_id,)).fetchone())
        rep["is_demo"] = bool(rep.get("is_demo"))
        return {"report": rep}

    return None
