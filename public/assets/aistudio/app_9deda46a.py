from pathlib import Path
import re

import pandas as pd
import pydeck as pdk
import streamlit as st
from src.river_data import (
    exact_station_match,
    load_river_data,
)
from src.risk_engine import RISK_THRESHOLDS, calculate_risk
from src.india_config import (
    connected_states,
    state_data_path,
)


PROJECT_ROOT = Path(__file__).resolve().parent
DATA_PATH = Path(__file__).resolve().parent / "data" / "rainfall.csv"


def find_column(columns, keywords):
    """Find a relevant field using the headers present in the loaded CSV."""
    normalized = {
        column: re.sub(r"[^a-z0-9]", "", str(column).lower())
        for column in columns
    }

    # Prefer exact matches so a short word does not match the wrong header.
    for keyword in keywords:
        target = re.sub(r"[^a-z0-9]", "", keyword.lower())
        for column, name in normalized.items():
            if name == target:
                return column

    for keyword in keywords:
        target = re.sub(r"[^a-z0-9]", "", keyword.lower())
        for column, name in normalized.items():
            if target in name:
                return column

    return None


def find_coordinate_column(columns, axis):
    """Find latitude/longitude headers by actual header words, including abbreviations."""
    aliases = {"latitude": {"latitude", "lat"}, "longitude": {"longitude", "lon", "lng", "long"}}
    allowed = aliases[axis]

    for column in columns:
        words = set(re.findall(r"[a-z0-9]+", str(column).lower()))
        if words & allowed:
            return column
    return None


def identify_columns(data):
    """Identify fields from the headers actually present in the CSV."""
    rainfall_column = find_column(
        data.columns, ["rainfall", "precipitation", "precip", "rain"]
    )
    district_column = find_column(data.columns, ["district"])
    station_column = find_column(data.columns, ["station"])

    datetime_column = find_column(
        data.columns,
        ["datetime", "timestamp", "dateandtime", "observationdatetime"],
    )
    date_column = find_column(data.columns, ["date"])
    time_column = find_column(data.columns, ["time"])
    latitude_column = find_coordinate_column(data.columns, "latitude")
    longitude_column = find_coordinate_column(data.columns, "longitude")

    return (
        rainfall_column,
        district_column,
        station_column,
        datetime_column,
        date_column,
        time_column,
        latitude_column,
        longitude_column,
    )


def add_parsed_datetime(data, datetime_column, date_column, time_column):
    """Parse the CSV's actual combined or separate observation-time fields."""
    if datetime_column is not None:
        source = data[datetime_column]
        label = str(datetime_column)
    elif date_column is not None and time_column is not None:
        source = (
            data[date_column].astype("string").str.strip()
            + " "
            + data[time_column].astype("string").str.strip()
        )
        label = f"{date_column} + {time_column}"
    elif date_column is not None:
        source = data[date_column]
        label = str(date_column)
    elif time_column is not None:
        source = data[time_column]
        label = str(time_column)
    else:
        return None, None

    data["_dashboard_datetime"] = pd.to_datetime(
        source, format="mixed", dayfirst=True, errors="coerce"
    )
    return "_dashboard_datetime", label


@st.cache_data(show_spinner=False)
def load_rainfall_csv(path):
    """Cache the real rainfall CSV between district-selector reruns."""
    return pd.read_csv(path)


@st.cache_data(show_spinner=False)
def load_rainfall_sources(sources):
    """Load only existing configured rainfall files and tag each source state."""
    frames = []
    for state, path in sources:
        frame = pd.read_csv(path)
        frame["_platform_state"] = state
        frames.append(frame)
    if not frames:
        return pd.DataFrame()
    return pd.concat(frames, ignore_index=True, sort=False)


@st.cache_data(show_spinner=False)
def load_river_csv(path):
    """Cache the real river CSV and its header-derived field names."""
    return load_river_data(path)


@st.cache_data(show_spinner=False)
def load_river_sources(sources):
    """Load and combine only existing configured river files."""
    frames = []
    detected_columns = None
    datetime_label = None
    for state, path in sources:
        frame, columns, label = load_river_data(path)
        frame["_platform_state"] = state
        frames.append(frame)
        detected_columns = columns
        datetime_label = label
    if not frames:
        return pd.DataFrame(), {}, None
    return pd.concat(frames, ignore_index=True, sort=False), detected_columns or {}, datetime_label


def sources_for_states(states, kind):
    """Resolve files from existing legacy paths and future state connector paths."""
    return tuple(
        (state, str(path))
        for state in states
        if (path := state_data_path(PROJECT_ROOT, state, kind)) is not None
    )


def format_measurement(value, unit):
    """Format a finite measurement or clearly mark it unavailable."""
    if value is None or pd.isna(value):
        return "Data unavailable"
    return f"{float(value):g} {unit}"


def rainfall_window_total(site_records, rainfall_column, datetime_column, latest_time, hours):
    """Sum a station's rainfall only when the hourly window is sufficiently covered."""
    if rainfall_column is None or datetime_column is None or pd.isna(latest_time):
        return None, 0

    start_time = latest_time - pd.Timedelta(hours=hours)
    window = site_records[
        (site_records[datetime_column] > start_time)
        & (site_records[datetime_column] <= latest_time)
    ].dropna(subset=[rainfall_column])
    covered_hours = window[datetime_column].dt.floor("h").nunique()
    if covered_hours < hours:
        return None, int(covered_hours)
    return float(window[rainfall_column].sum()), int(covered_hours)


def latest_station_map_data(records, columns, datetime_column):
    """Return one most-recent actual coordinate per rainfall station."""
    station_column = columns["station"]
    district_column = columns["district"]
    latitude_column = columns["latitude"]
    longitude_column = columns["longitude"]
    rainfall_column = columns["rainfall"]

    if latitude_column is None or longitude_column is None:
        return pd.DataFrame()

    points = records.copy()
    points[latitude_column] = pd.to_numeric(points[latitude_column], errors="coerce")
    points[longitude_column] = pd.to_numeric(points[longitude_column], errors="coerce")
    points = points.dropna(subset=[latitude_column, longitude_column])
    points = points[
        points[latitude_column].between(-90, 90)
        & points[longitude_column].between(-180, 180)
    ]
    if points.empty:
        return pd.DataFrame()

    groups = [column for column in [district_column, station_column] if column is not None]
    if groups:
        if datetime_column is not None:
            points = points.sort_values(datetime_column, kind="stable", na_position="first")
        points = points.groupby(groups, dropna=False, sort=False).tail(1)

    return pd.DataFrame(
        {
            "latitude": points[latitude_column],
            "longitude": points[longitude_column],
            "station": points[station_column].astype("string").str.strip()
            if station_column is not None
            else "Data unavailable",
            "district": points[district_column].astype("string").str.strip()
            if district_column is not None
            else "Data unavailable",
            "rainfall_mm": pd.to_numeric(points[rainfall_column], errors="coerce")
            if rainfall_column is not None
            else float("nan"),
            "date_time": points[datetime_column].astype(str)
            if datetime_column is not None
            else "Data unavailable",
        }
    )


def latest_river_map_data(records, columns):
    """Prepare one valid, latest actual coordinate per river station."""
    latitude_column = columns.get("latitude")
    longitude_column = columns.get("longitude")
    station_column = columns.get("station")
    district_column = columns.get("district_location")
    river_column = columns.get("river")

    if latitude_column is None or longitude_column is None or records.empty:
        return pd.DataFrame()

    points = records.copy()
    points[latitude_column] = pd.to_numeric(points[latitude_column], errors="coerce")
    points[longitude_column] = pd.to_numeric(points[longitude_column], errors="coerce")
    points = points.dropna(subset=[latitude_column, longitude_column])
    points = points[
        points[latitude_column].between(-90, 90)
        & points[longitude_column].between(-180, 180)
    ]
    if points.empty:
        return pd.DataFrame()

    groups = [column for column in [district_column, station_column] if column is not None]
    if groups:
        points = points.sort_values("_river_datetime", kind="stable", na_position="first")
        points = points.groupby(groups, dropna=False, sort=False).tail(1)

    return pd.DataFrame(
        {
            "latitude": points[latitude_column],
            "longitude": points[longitude_column],
            "station": points[station_column].astype("string").str.strip()
            if station_column is not None
            else "Data unavailable",
            "district": points[district_column].astype("string").str.strip()
            if district_column is not None
            else "Data unavailable",
            "river": points[river_column].astype("string").str.strip()
            if river_column is not None
            else "Data unavailable",
            "discharge": pd.to_numeric(points[columns["discharge"]], errors="coerce")
            if columns.get("discharge") is not None
            else float("nan"),
            "date_time": points["_river_datetime"].astype(str),
        }
    )


def latest_row(records, datetime_column):
    """Choose the latest actual record, with file order as a fallback."""
    if records.empty:
        return None
    if datetime_column is not None and records[datetime_column].notna().any():
        ordered = records.sort_values(datetime_column, kind="stable", na_position="first")
        return ordered.iloc[-1]
    return records.iloc[-1]


def inject_dashboard_styles():
    """Apply a restrained navy-and-slate monitoring dashboard theme."""
    st.markdown(
        """
        <style>
        :root {
            --navy-950: #091626;
            --navy-900: #10233b;
            --navy-800: #193452;
            --blue-700: #285a83;
            --ink: #162538;
            --muted: #68798c;
            --line: #dbe3eb;
            --canvas: #eef2f6;
            --white: #ffffff;
            --green: #207453;
            --amber: #a86a12;
            --red: #a83b3b;
        }
        .stApp { background: var(--canvas); color: var(--ink); }
        [data-testid="stHeader"] { background: transparent; }
        [data-testid="stMainBlockContainer"] {
            max-width: 1600px;
            padding: 1.15rem clamp(1rem, 2vw, 2rem) 2rem;
        }
        [data-testid="stSidebar"] {
            background: var(--navy-950);
            border-right: 1px solid #22354d;
        }
        [data-testid="stSidebar"] * { color: #e5edf5; }
        [data-testid="stSidebar"] [data-testid="stSelectbox"] label {
            color: #c0cedc;
            font-size: .8rem;
            font-weight: 600;
        }
        [data-testid="stSidebar"] [data-baseweb="select"] > div {
            background: #142a43;
            border-color: #39516d;
        }
        [data-testid="stSidebar"] [data-testid="stMarkdownContainer"] p {
            margin-bottom: .35rem;
        }
        .sidebar-brand {
            padding: .3rem 0 1.15rem;
            border-bottom: 1px solid #2b3e55;
            margin-bottom: 1rem;
        }
        .sidebar-brand .mark {
            color: #91bddf;
            font-size: .68rem;
            font-weight: 700;
            letter-spacing: 0;
            text-transform: uppercase;
        }
        .sidebar-brand .name {
            margin-top: .3rem;
            color: #fff;
            font-size: 1rem;
            font-weight: 700;
        }
        .sidebar-section {
            margin: 1.1rem 0 .45rem;
            color: #91a7be;
            font-size: .67rem;
            font-weight: 700;
            letter-spacing: 0;
            text-transform: uppercase;
        }
        .source-line {
            display: flex;
            align-items: center;
            gap: .55rem;
            margin: .52rem 0;
            color: #d4dfeb;
            font-size: .82rem;
        }
        .source-dot {
            width: .48rem;
            height: .48rem;
            border-radius: 50%;
            background: #52bd8a;
            flex: 0 0 .48rem;
        }
        .source-dot.pending { background: #708196; }
        .top-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1.5rem;
            min-height: 136px;
            padding: 1.6rem clamp(1.25rem, 3vw, 2.5rem);
            border: 1px solid #203752;
            border-radius: 10px;
            background: linear-gradient(112deg, var(--navy-950), var(--navy-800));
            color: white;
            box-shadow: 0 8px 22px rgb(16 35 59 / 12%);
        }
        .top-header .kicker {
            margin-bottom: .35rem;
            color: #9ebbd3;
            font-size: .67rem;
            font-weight: 700;
            letter-spacing: 0;
        }
        .top-header h1 {
            margin: 0;
            color: #fff;
            font-size: 1.55rem;
            line-height: 1.25;
            font-weight: 700;
        }
        .top-header .subtitle {
            margin-top: .52rem;
            color: #c1d0df;
            font-size: .83rem;
        }
        .system-status {
            min-width: 190px;
            padding: .8rem 1rem;
            border: 1px solid #47627c;
            border-radius: 7px;
            background: rgb(255 255 255 / 5%);
        }
        .system-status .label {
            color: #adc0d2;
            font-size: .65rem;
            font-weight: 700;
            letter-spacing: 0;
        }
        .system-status .value {
            display: flex;
            align-items: center;
            gap: .48rem;
            margin-top: .35rem;
            color: #fff;
            font-size: .88rem;
            font-weight: 700;
        }
        .status-light {
            width: .5rem;
            height: .5rem;
            border-radius: 50%;
            background: #54c18b;
        }
        .status-light.partial { background: #e0aa4c; }
        .disclaimer-line {
            margin: .55rem .15rem 1.2rem;
            color: #68798c;
            font-size: .72rem;
        }
        .section-heading {
            margin: 1.3rem 0 .7rem;
            color: #354a60;
            font-size: .77rem;
            font-weight: 800;
            letter-spacing: 0;
        }
        .subsection-heading {
            margin: .2rem 0 .75rem;
            color: #314860;
            font-size: .78rem;
            font-weight: 800;
            letter-spacing: 0;
        }
        [data-testid="stVerticalBlockBorderWrapper"] {
            border-color: var(--line);
            border-radius: 8px;
            background: var(--white);
            box-shadow: 0 2px 8px rgb(20 39 60 / 4%);
        }
        [data-testid="stMetric"] {
            min-height: 118px;
            padding: 1rem 1.05rem;
            border: 1px solid var(--line);
            border-top: 3px solid #47769b;
            border-radius: 8px;
            background: var(--white);
            box-shadow: 0 2px 8px rgb(20 39 60 / 4%);
        }
        [data-testid="stMetricLabel"] p {
            color: #627489;
            font-size: .68rem;
            font-weight: 800;
            letter-spacing: 0;
        }
        [data-testid="stMetricValue"] {
            color: #18324e;
            font-size: 1.45rem;
            font-weight: 750;
        }
        .risk-banner {
            padding: 1rem 1.15rem;
            border-left: 4px solid #4b7e9f;
            border-radius: 6px;
            background: #f4f7fa;
        }
        .risk-banner.low { border-left-color: #358363; }
        .risk-banner.moderate { border-left-color: #c58a2c; }
        .risk-banner.high { border-left-color: #b64646; }
        .risk-level {
            color: #193550;
            font-size: 1.6rem;
            font-weight: 800;
        }
        .risk-score {
            margin-top: .28rem;
            color: #66798d;
            font-size: .82rem;
        }
        .small-note { color: #708196; font-size: .72rem; }
        .legend-row {
            display: flex;
            flex-wrap: wrap;
            gap: 1.1rem;
            margin: .25rem 0 .6rem;
            color: #617489;
            font-size: .73rem;
        }
        .legend-dot {
            display: inline-block;
            width: .55rem;
            height: .55rem;
            margin-right: .38rem;
            border-radius: 50%;
            background: #2b8b70;
        }
        .legend-dot.river { background: #397bb2; }
        .legend-dot.district { background: #c38a37; }
        .coming-next {
            padding: .9rem 1rem;
            border: 1px solid var(--line);
            border-radius: 8px;
            background: #fff;
        }
        .coming-next .status {
            color: #5d7186;
            font-size: .68rem;
            font-weight: 800;
            letter-spacing: 0;
        }
        .dashboard-footer {
            margin-top: 1.8rem;
            padding-top: .9rem;
            border-top: 1px solid #d5dee7;
            color: #738397;
            font-size: .7rem;
        }
        @media (max-width: 760px) {
            .top-header { align-items: flex-start; flex-direction: column; }
            .system-status { min-width: 0; width: 100%; }
            [data-testid="stMetric"] { min-height: 104px; }
        }
        </style>
        """,
        unsafe_allow_html=True,
    )


def main():
    st.set_page_config(
        page_title="India Flood Intelligence | Early-Warning & Decision Support Platform",
        layout="wide",
    )
    inject_dashboard_styles()

    with st.sidebar:
        st.markdown(
            """
            <div class="sidebar-brand">
              <div class="mark">India Flood Intelligence</div>
              <div class="name">India Flood Intelligence</div>
            </div>
            <div class="sidebar-section">Location</div>
            """,
            unsafe_allow_html=True,
        )
        st.markdown("<div class='sidebar-section'>State</div><div class='source-line'>Karnataka</div>", unsafe_allow_html=True)
    selected_state = "Karnataka"
    # Karnataka always reads the user's protected root-level rainfall file.
    if selected_state == "Karnataka":
        selected_rainfall_sources = (
            ((selected_state, str(DATA_PATH)),) if DATA_PATH.is_file() else ()
        )
    else:
        selected_rainfall_sources = sources_for_states((selected_state,), "rainfall")
    selected_river_sources = sources_for_states((selected_state,), "river")
    rainfall_data = pd.DataFrame()
    rainfall_available = False
    rainfall_error = None
    if selected_rainfall_sources:
        try:
            rainfall_data = load_rainfall_sources(selected_rainfall_sources)
            rainfall_available = not rainfall_data.empty
            if not rainfall_available:
                rainfall_error = "Rainfall CSV contains no observation records."
        except (OSError, UnicodeError, pd.errors.ParserError, pd.errors.EmptyDataError) as error:
            rainfall_error = f"Could not read rainfall CSV: {error}"
    else:
        rainfall_error = f"Real-time rainfall data not connected for {selected_state} yet."

    rainfall_columns = identify_columns(rainfall_data)
    (
        rainfall_column,
        district_column,
        station_column,
        direct_datetime_column,
        date_column,
        time_column,
        latitude_column,
        longitude_column,
    ) = rainfall_columns

    river_data = pd.DataFrame()
    river_columns = {}
    river_datetime_label = None
    river_available = False
    river_error = None
    if selected_river_sources:
        try:
            river_data, river_columns, river_datetime_label = load_river_sources(selected_river_sources)
            river_available = not river_data.empty
            if not river_available:
                river_error = "River CSV contains no observation records."
        except (OSError, UnicodeError, pd.errors.ParserError, pd.errors.EmptyDataError, ValueError) as error:
            river_error = f"Could not read river CSV: {error}"
    else:
        river_error = f"No real river telemetry connected for {selected_state}."

    if rainfall_available and district_column is not None:
        state_districts = sorted(
            rainfall_data[district_column].dropna().astype(str).str.strip().unique().tolist()
        )
    else:
        state_districts = []

    if state_districts:
        district_options = ["All districts"] + state_districts
        selected_district = st.sidebar.selectbox("District", district_options, index=0)
    else:
        district_options = ["District data not available for this state."]
        selected_district = st.sidebar.selectbox(
            "District", district_options, disabled=True
        )

    map_view = "Selected District" if selected_district != "All districts" else "Karnataka"
    with st.sidebar:
        st.markdown(
            '<div class="sidebar-section">Monitoring mode</div><div class="source-line"><span class="source-dot"></span>Live Monitoring</div>',
            unsafe_allow_html=True,
        )

    rainfall_connected_states = connected_states(PROJECT_ROOT, "rainfall")
    river_connected_states = connected_states(PROJECT_ROOT, "river")

    with st.sidebar:
        st.markdown('<div class="sidebar-section">Data sources</div>', unsafe_allow_html=True)
        st.markdown(
            f'<div class="source-line"><span class="source-dot {"" if rainfall_available else "pending"}"></span>Rainfall telemetry · {"Connected" if rainfall_available else "Unavailable"}</div>'
            f'<div class="source-line"><span class="source-dot {"" if river_available else "pending"}"></span>River telemetry · {"Connected" if river_available else "Unavailable"}</div>'
            '<div class="source-line"><span class="source-dot pending"></span>Satellite monitoring · Coming soon</div>'
            '<div class="source-line"><span class="source-dot pending"></span>AI/ML · Coming soon</div>',
            unsafe_allow_html=True,
        )

    system_ready = rainfall_available and river_available
    system_label = "Data Connected" if system_ready else "Partial Data Connection"
    system_class = "" if system_ready else "partial"
    st.markdown(
        f"""
        <header class="top-header">
          <div>
            <div class="kicker">KARNATAKA FLOOD INTELLIGENCE</div>
            <h1>Early-Warning &amp; Decision Support Platform</h1>
          </div>
          <div class="system-status">
            <div class="label">SYSTEM STATUS</div>
            <div class="value"><span class="status-light {system_class}"></span>{system_label}</div>
          </div>
        </header>
        <div class="disclaimer-line">Prototype decision-support system &bull; Not an official flood warning</div>
        """,
        unsafe_allow_html=True,
    )

    rainfall_datetime_column = None
    rainfall_datetime_label = None
    rainfall_records = rainfall_data.copy()
    if rainfall_available:
        rainfall_datetime_column, rainfall_datetime_label = add_parsed_datetime(
            rainfall_records,
            direct_datetime_column,
            date_column,
            time_column,
        )
        if rainfall_column is not None:
            rainfall_records[rainfall_column] = pd.to_numeric(
                rainfall_records[rainfall_column], errors="coerce"
            )

    district_values = (
        rainfall_records[district_column].astype("string").str.strip()
        if district_column is not None and not rainfall_records.empty
        else pd.Series(dtype="string")
    )
    has_selected_district = bool(state_districts) and selected_district != "All districts"
    if has_selected_district and district_column is not None:
        district_records = rainfall_records[
            district_values.str.casefold() == selected_district.casefold()
        ].copy()
    else:
        district_records = rainfall_records.copy()

    if state_districts and selected_district != "All districts" and district_column is None and rainfall_available:
        district_records = rainfall_records.iloc[0:0].copy()

    latest_rainfall_row = latest_row(district_records, rainfall_datetime_column)
    latest_rainfall = None
    latest_rainfall_time = pd.NaT
    latest_station = None
    latest_district = None
    rainfall_6h = None
    rainfall_24h = None
    rainfall_station_count = 0
    rainfall_site_records = pd.DataFrame()

    if latest_rainfall_row is not None:
        if rainfall_column is not None:
            latest_rainfall = pd.to_numeric(latest_rainfall_row[rainfall_column], errors="coerce")
        if rainfall_datetime_column is not None:
            latest_rainfall_time = latest_rainfall_row[rainfall_datetime_column]
        if station_column is not None and pd.notna(latest_rainfall_row[station_column]):
            latest_station = str(latest_rainfall_row[station_column]).strip()
            same_station = district_records[
                district_records[station_column].astype("string").str.strip().str.casefold()
                == latest_station.casefold()
            ]
            if district_column is not None and pd.notna(latest_rainfall_row[district_column]):
                same_district = (
                    same_station[district_column].astype("string").str.strip().str.casefold()
                    == str(latest_rainfall_row[district_column]).strip().casefold()
                )
                same_station = same_station[same_district]
            rainfall_site_records = same_station.copy()
        else:
            rainfall_site_records = district_records.copy()
        if district_column is not None and pd.notna(latest_rainfall_row.get(district_column)):
            latest_district = str(latest_rainfall_row[district_column]).strip()
        if rainfall_column is not None:
            rainfall_6h, _ = rainfall_window_total(
                rainfall_site_records, rainfall_column, rainfall_datetime_column,
                latest_rainfall_time, 6
            )
            rainfall_24h, _ = rainfall_window_total(
                rainfall_site_records, rainfall_column, rainfall_datetime_column,
                latest_rainfall_time, 24
            )

    if station_column is not None and district_records.shape[0] > 0:
        rainfall_station_count = int(
            district_records[station_column].dropna().astype(str).str.strip().nunique()
        )

    map_column_names = dict(
        zip(
            (
                "rainfall",
                "district",
                "station",
                "datetime",
                "date",
                "time",
                "latitude",
                "longitude",
            ),
            rainfall_columns,
        )
    )
    if map_view == "India":
        all_rainfall_sources = sources_for_states(rainfall_connected_states, "rainfall")
        try:
            map_rainfall_records = load_rainfall_sources(all_rainfall_sources)
        except (OSError, UnicodeError, pd.errors.ParserError, pd.errors.EmptyDataError):
            map_rainfall_records = pd.DataFrame()
        map_rainfall_columns = identify_columns(map_rainfall_records)
        map_rainfall_time, _ = add_parsed_datetime(
            map_rainfall_records,
            map_rainfall_columns[3],
            map_rainfall_columns[4],
            map_rainfall_columns[5],
        ) if not map_rainfall_records.empty else (None, None)
        map_rainfall_names = dict(
            zip(
                ("rainfall", "district", "station", "datetime", "date", "time", "latitude", "longitude"),
                map_rainfall_columns,
            )
        )
    else:
        map_rainfall_records = rainfall_records if map_view == "Selected State" else district_records
        map_rainfall_columns = rainfall_columns
        map_rainfall_time = rainfall_datetime_column
        map_rainfall_names = map_column_names

    map_data = latest_station_map_data(
        map_rainfall_records, map_rainfall_names, map_rainfall_time
    )
    if map_view == "Selected District" and has_selected_district and district_column is not None:
        map_data = map_data[
            map_data["district"].astype("string").str.casefold() == selected_district.casefold()
        ]

    river_display_records = river_data.copy()
    river_district_column = river_columns.get("district_location")
    river_station_column = river_columns.get("station")
    river_discharge_column = river_columns.get("discharge")
    if river_available and has_selected_district and river_district_column is not None:
        river_display_records = river_display_records[
            river_display_records[river_district_column]
            .astype("string").str.strip().str.casefold() == selected_district.casefold()
        ].copy()
    elif river_available and has_selected_district and river_district_column is None:
        river_display_records = river_display_records.iloc[0:0].copy()

    if map_view == "India":
        all_river_sources = sources_for_states(river_connected_states, "river")
        try:
            map_river_records, map_river_columns, _ = load_river_sources(all_river_sources)
        except (OSError, UnicodeError, pd.errors.ParserError, pd.errors.EmptyDataError, ValueError):
            map_river_records, map_river_columns = pd.DataFrame(), {}
    elif map_view == "Selected State":
        map_river_records, map_river_columns = river_data, river_columns
    else:
        map_river_records, map_river_columns = river_display_records, river_columns

    latest_river_row = latest_row(river_display_records, "_river_datetime")
    latest_river_discharge = None
    latest_river_station = None
    latest_river_name = None
    latest_river_time = pd.NaT
    previous_river_row = None
    previous_matched_discharge = None
    risk_river_discharge = None
    river_match_rows = pd.DataFrame()

    if latest_river_row is not None:
        latest_river_discharge = latest_river_row.get("_river_discharge")
        latest_river_time = latest_river_row.get("_river_datetime", pd.NaT)
        if river_station_column is not None:
            latest_river_station = str(latest_river_row[river_station_column]).strip()
        river_name_column = river_columns.get("river")
        if river_name_column is not None and pd.notna(latest_river_row[river_name_column]):
            latest_river_name = str(latest_river_row[river_name_column]).strip()
        if river_station_column is not None:
            same_station = (
                river_display_records[river_station_column]
                .astype("string").str.strip().str.casefold()
                == str(latest_river_row[river_station_column]).strip().casefold()
            )
            river_history = river_display_records[same_station]
            if river_district_column is not None and pd.notna(latest_river_row[river_district_column]):
                same_district = (
                    river_history[river_district_column]
                    .astype("string").str.strip().str.casefold()
                    == str(latest_river_row[river_district_column]).strip().casefold()
                )
                river_history = river_history[same_district]
            river_history = river_history.sort_values("_river_datetime", kind="stable")
            if len(river_history) > 1:
                previous_river_row = river_history.iloc[-2]

    # Risk uses river data only for an exact district/station match near the rainfall observation.
    if (
        river_available
        and latest_rainfall_row is not None
        and latest_station is not None
        and latest_district is not None
    ):
        river_match_rows = exact_station_match(
            river_data, river_columns, latest_district, latest_station
        )
        if not river_match_rows.empty and pd.notna(latest_rainfall_time):
            river_match_rows = river_match_rows[
                river_match_rows["_river_datetime"] <= latest_rainfall_time
            ].sort_values("_river_datetime", kind="stable")
            if not river_match_rows.empty:
                matched_latest = river_match_rows.iloc[-1]
                age = latest_rainfall_time - matched_latest["_river_datetime"]
                if age <= pd.Timedelta(hours=1):
                    risk_river_discharge = matched_latest["_river_discharge"]
                    if len(river_match_rows) > 1:
                        previous_matched_discharge = river_match_rows.iloc[-2]["_river_discharge"]

    if latest_rainfall is None:
        risk_result = calculate_risk()
    else:
        risk_result = calculate_risk(
            rainfall_1h_mm=latest_rainfall,
            rainfall_6h_mm=rainfall_6h,
            rainfall_24h_mm=rainfall_24h,
            river_discharge=risk_river_discharge,
            previous_river_discharge=previous_matched_discharge,
            river_data_available=risk_river_discharge is not None,
        )
    risk_level = risk_result["risk_level"]
    risk_score = risk_result["risk_score"]
    risk_class = risk_level.lower() if risk_level in {"LOW", "MODERATE", "HIGH"} else "unavailable"
    risk_display = risk_level if risk_score is not None else "DATA UNAVAILABLE"

    st.markdown('<div class="section-heading">LIVE SITUATION OVERVIEW</div>', unsafe_allow_html=True)
    metric_columns = st.columns(5, gap="small")
    metric_values = [
        ("CURRENT RAINFALL", format_measurement(latest_rainfall, "mm"), "Latest observation"),
        ("6-HOUR RAINFALL", format_measurement(rainfall_6h, "mm"), "Accumulated rainfall"),
        ("24-HOUR RAINFALL", format_measurement(rainfall_24h, "mm"), "Accumulated rainfall"),
        ("RIVER DISCHARGE", format_measurement(latest_river_discharge, "m3/s"), "Latest observation"),
        ("FLOOD RISK", risk_display, "Prototype indicator"),
    ]
    for column, (label, value, detail) in zip(metric_columns, metric_values):
        with column:
            st.metric(label, value)
            st.caption(detail)

    river_map_data = latest_river_map_data(map_river_records, map_river_columns)
    rainfall_map_points = map_data.copy()
    if not rainfall_map_points.empty:
        rainfall_map_points["site_type"] = "Rainfall station"
        rainfall_map_points["reading"] = rainfall_map_points["rainfall_mm"].map(
            lambda value: format_measurement(value, "mm")
        )
        rainfall_map_points["river"] = "Data unavailable"
    if not river_map_data.empty:
        river_map_data["site_type"] = "River station"
        river_map_data["reading"] = river_map_data["discharge"].map(
            lambda value: format_measurement(value, "m3/s")
        )
    map_points = pd.concat(
        [rainfall_map_points, river_map_data], ignore_index=True, sort=False
    )

    st.markdown('<div class="section-heading">KARNATAKA FLOOD MONITORING MAP</div>', unsafe_allow_html=True)
    with st.container(border=True):
        st.markdown(
            f'<div class="legend-row"><span><i class="legend-dot"></i>Rainfall station ({len(rainfall_map_points)})</span>'
            f'<span><i class="legend-dot river"></i>River station ({len(river_map_data)})</span>'
            f'<span><i class="legend-dot district"></i>Map view: {map_view}</span></div>',
            unsafe_allow_html=True,
        )
        if map_points.empty:
            st.caption("Map data unavailable for the current selection.")
        else:
            map_center_lat = float(map_points["latitude"].mean())
            map_center_lon = float(map_points["longitude"].mean())
            map_layers = []
            if not rainfall_map_points.empty:
                map_layers.append(
                    pdk.Layer(
                        "ScatterplotLayer",
                        data=rainfall_map_points,
                        get_position="[longitude, latitude]",
                        get_radius=550,
                        get_fill_color=[39, 139, 107, 220],
                        get_line_color=[255, 255, 255, 220],
                        line_width_min_pixels=1,
                        pickable=True,
                        auto_highlight=True,
                    )
                )
            if not river_map_data.empty:
                map_layers.append(
                    pdk.Layer(
                        "ScatterplotLayer",
                        data=river_map_data,
                        get_position="[longitude, latitude]",
                        get_radius=700,
                        get_fill_color=[55, 119, 181, 220],
                        get_line_color=[255, 255, 255, 230],
                        line_width_min_pixels=1,
                        pickable=True,
                        auto_highlight=True,
                    )
                )
            st.pydeck_chart(
                pdk.Deck(
                    layers=map_layers,
                    initial_view_state=pdk.ViewState(
                        latitude=map_center_lat,
                        longitude=map_center_lon,
                        zoom=6 if map_view == "Karnataka" else 9,
                        pitch=0,
                    ),
                    tooltip={
                        "text": "{site_type}\nStation: {station}\nDistrict: {district}\nRiver: {river}\nReading: {reading}\nDate/time: {date_time}"
                    },
                ),
                width="stretch",
                height=480,
            )
            st.caption(
                f"Showing {len(rainfall_map_points)} active rainfall stations with valid source coordinates."
                if len(rainfall_map_points)
                else "No connected rainfall stations for this map scope."
            )

    st.markdown('<div class="section-heading">CURRENT CONDITIONS</div>', unsafe_allow_html=True)
    rainfall_panel, river_panel = st.columns(2, gap="medium")
    with rainfall_panel:
        with st.container(border=True):
            st.markdown('<div class="subsection-heading">RAINFALL CONDITIONS</div>', unsafe_allow_html=True)
            if latest_rainfall_row is None:
                if selected_state not in rainfall_connected_states:
                    st.caption(f"Real-time rainfall data not connected for {selected_state} yet.")
                elif state_districts and selected_district != "All districts":
                    st.caption(f"No rainfall records available for {selected_district} in the current dataset.")
                else:
                    st.caption(rainfall_error or "Rainfall data unavailable.")
            else:
                latitude = None
                longitude = None
                if latitude_column is not None and longitude_column is not None:
                    latitude = pd.to_numeric(latest_rainfall_row[latitude_column], errors="coerce")
                    longitude = pd.to_numeric(latest_rainfall_row[longitude_column], errors="coerce")
                valid_coordinates = (
                    latitude is not None
                    and longitude is not None
                    and pd.notna(latitude)
                    and pd.notna(longitude)
                    and -90 <= latitude <= 90
                    and -180 <= longitude <= 180
                )
                st.markdown(f"**Station**  {latest_station or 'Data unavailable'}")
                st.markdown(f"**District**  {latest_district or 'Data unavailable'}")
                st.markdown(f"**Latest rainfall**  {format_measurement(latest_rainfall, 'mm')}")
                st.markdown(
                    f"**Observation time**  {latest_rainfall_time if pd.notna(latest_rainfall_time) else 'Data unavailable'}"
                )
                st.markdown(
                    f"**Latitude / Longitude**  {latitude}, {longitude}"
                    if valid_coordinates
                    else "**Latitude / Longitude**  Data unavailable"
                )
                st.markdown(f"**Stations in view**  {rainfall_station_count}")

    with river_panel:
        with st.container(border=True):
            st.markdown('<div class="subsection-heading">RIVER CONDITIONS</div>', unsafe_allow_html=True)
            if not river_available:
                st.caption(river_error or "River data unavailable.")
            elif latest_river_row is None:
                st.caption("No matching river station found for this district.")
            else:
                river_name_column = river_columns.get("river")
                river_timestamp = latest_river_row.get("_river_datetime", pd.NaT)
                st.markdown(f"**Station**  {latest_river_station or 'Data unavailable'}")
                st.markdown(f"**River**  {latest_river_name or 'Data unavailable'}")
                st.markdown(f"**Latest discharge**  {format_measurement(latest_river_discharge, 'm3/s')}")
                st.markdown(
                    f"**Observation time**  {river_timestamp if pd.notna(river_timestamp) else 'Data unavailable'}"
                )
                if previous_river_row is not None:
                    previous_time = previous_river_row.get("_river_datetime", pd.NaT)
                    previous_text = format_measurement(previous_river_row.get("_river_discharge"), "m3/s")
                    if pd.notna(previous_time):
                        previous_text += f" · {previous_time}"
                else:
                    previous_text = "Data unavailable"
                st.markdown(f"**Previous discharge**  {previous_text}")
                if has_selected_district and risk_river_discharge is None:
                    st.caption("No matching river station found for this district.")
                elif latest_district and latest_station and risk_river_discharge is None:
                    st.caption("No exact rainfall-to-river station match for the latest observation.")
                if river_name_column is None:
                    st.caption("River-name field is not present in the river CSV.")

    st.markdown('<div class="section-heading">RISK ASSESSMENT</div>', unsafe_allow_html=True)
    risk_panel, action_panel = st.columns([1.3, 1], gap="medium")
    with risk_panel:
        with st.container(border=True):
            st.markdown('<div class="subsection-heading">FLOOD RISK ASSESSMENT</div>', unsafe_allow_html=True)
            score_text = f"{risk_score} / 100" if risk_score is not None else "Data unavailable"
            st.markdown(
                f'<div class="risk-banner {risk_class}"><div class="risk-level">{risk_level}</div>'
                f'<div class="risk-score">Risk score: {score_text}</div></div>',
                unsafe_allow_html=True,
            )
            current_available = latest_rainfall is not None and pd.notna(latest_rainfall)
            six_hour_available = rainfall_6h is not None and pd.notna(rainfall_6h)
            day_available = rainfall_24h is not None and pd.notna(rainfall_24h)
            river_factor_available = risk_river_discharge is not None and pd.notna(risk_river_discharge)
            st.markdown("**FACTORS CONSIDERED**")
            factors = [
                ("Current rainfall", current_available),
                ("Recent rainfall (6-hour)", six_hour_available),
                ("24-hour rainfall", day_available),
                ("River discharge", river_factor_available),
            ]
            factor_columns = st.columns(2)
            for index, (factor, available) in enumerate(factors):
                symbol = "✓" if available else "—"
                detail = "Available" if available else "Data unavailable"
                factor_columns[index % 2].caption(f"{symbol}  {factor} · {detail}")
            st.markdown("**WHY THIS RISK?**")
            latest_text = format_measurement(latest_rainfall, "mm")
            river_text = format_measurement(risk_river_discharge, "m3/s")
            st.markdown(f"- Latest rainfall: {latest_text}")
            st.markdown(f"- 6-hour rainfall: {format_measurement(rainfall_6h, 'mm')}")
            st.markdown(f"- 24-hour rainfall: {format_measurement(rainfall_24h, 'mm')}")
            st.markdown(f"- River discharge: {river_text}")
            st.caption(
                "Prototype risk indicator. Thresholds require calibration using historical flood events and official hydrological thresholds."
            )

    with action_panel:
        with st.container(border=True):
            st.markdown('<div class="subsection-heading">RECOMMENDED ACTION</div>', unsafe_allow_html=True)
            actions = {
                "LOW": "Continue monitoring rainfall and river conditions.",
                "MODERATE": "Increase monitoring and prepare response resources.",
                "HIGH": "Increase monitoring and prepare emergency response teams. Verify conditions with official authorities.",
                "UNAVAILABLE": "Risk cannot be calculated. Check data availability and consult official authorities.",
            }
            st.markdown(f"**{actions.get(risk_level, actions['UNAVAILABLE'])}**")
            st.markdown(
                '<div class="small-note">Always verify emergency decisions against official government advisories.</div>',
                unsafe_allow_html=True,
            )

    st.markdown('<div class="section-heading">STATE MONITORING STATUS</div>', unsafe_allow_html=True)
    state_status_columns = st.columns(5, gap="small")
    state_status_values = [
        ("STATE / UT", selected_state),
        ("RAINFALL", "CONNECTED" if selected_state in rainfall_connected_states else "NOT CONNECTED"),
        ("RIVER", "CONNECTED" if selected_state in river_connected_states else "NOT CONNECTED"),
        ("SATELLITE", "COMING SOON"),
        ("AI / ML", "COMING SOON"),
    ]
    for column, (label, value) in zip(state_status_columns, state_status_values):
        with column:
            with st.container(border=True):
                st.markdown(f"**{label}**")
                st.caption(value)

    st.markdown('<div class="section-heading">KARNATAKA DATA COVERAGE</div>', unsafe_allow_html=True)
    rainfall_coverage = ", ".join(rainfall_connected_states) or "No connected states"
    river_coverage = ", ".join(river_connected_states) or "No connected states"
    coverage_columns = st.columns(4, gap="small")
    coverage_values = [
        ("RAINFALL", f"{rainfall_coverage} connected; other states not connected yet"),
        ("RIVER", f"{river_coverage} connected; other states not connected yet"),
        ("SATELLITE", "COMING SOON"),
        ("AI / ML", "COMING SOON"),
    ]
    for column, (label, value) in zip(coverage_columns, coverage_values):
        with column:
            with st.container(border=True):
                st.markdown(f"**{label}**")
                st.caption(value)

    st.markdown('<div class="section-heading">DATA SOURCES</div>', unsafe_allow_html=True)
    rainfall_last_update = (
        rainfall_records[rainfall_datetime_column].max()
        if rainfall_datetime_column is not None and not rainfall_records.empty
        else pd.NaT
    )
    river_last_update = river_data["_river_datetime"].max() if river_available else pd.NaT
    data_status_columns = st.columns(4, gap="small")
    statuses = [
        ("RAINFALL", "CONNECTED" if rainfall_available else "UNAVAILABLE", rainfall_last_update),
        ("RIVER", "CONNECTED" if river_available else "UNAVAILABLE", river_last_update),
        ("SATELLITE", "COMING SOON", None),
        ("AI / ML", "COMING SOON", None),
    ]
    for column, (label, status, timestamp) in zip(data_status_columns, statuses):
        with column:
            with st.container(border=True):
                st.markdown(f"**{label}**")
                st.markdown(f"{status}")
                if timestamp is not None and pd.notna(timestamp):
                    st.caption(f"Last update · {timestamp}")
                elif label in {"RAINFALL", "RIVER"}:
                    st.caption("Last update · Data unavailable")

    st.markdown('<div class="section-heading">COMING NEXT</div>', unsafe_allow_html=True)
    with st.container(border=True):
        st.markdown('<div class="subsection-heading">SATELLITE FLOOD MONITORING</div>', unsafe_allow_html=True)
        satellite_column, satellite_status_column = st.columns([4, 1])
        with satellite_column:
            st.caption("Sentinel-1 based flood-inundation monitoring will be connected in the next development stage.")
        with satellite_status_column:
            st.markdown("**COMING SOON**")

    with st.expander("Technical data details and prototype thresholds"):
        st.caption("Prototype thresholds only. They are not official or operational values.")
        st.json(RISK_THRESHOLDS)
        st.write("Rainfall fields detected:", {"rainfall": rainfall_column, "district": district_column, "station": station_column, "time": rainfall_datetime_label, "latitude": latitude_column, "longitude": longitude_column})
        st.write("Rainfall records:", len(rainfall_data) if rainfall_available else 0)
        st.write("River fields detected:", river_columns)
        st.write("River records:", len(river_data) if river_available else 0)
        st.write("Training labels: Training labels are not available yet.")
        st.write("Feature preparation: `python src/prepare_training_data.py`")

    st.markdown(
        '<div class="dashboard-footer">INDIA FLOOD INTELLIGENCE<br>Early-Warning &amp; Decision Support Platform · Prototype for academic/PBL development</div>',
        unsafe_allow_html=True,
    )


if __name__ == "__main__":
    main()