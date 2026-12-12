"""
Risk Calculation Engine for Karnataka Flood Intelligence.
Implements multi-criteria hydrological screening based on rainfall intensity,
cumulative precipitation windows (6h, 24h), and river discharge dynamics.
"""

RISK_THRESHOLDS = {
    "rainfall_1h_mm": {
        "low": 15.0,
        "moderate": 35.0,
        "high": 65.0,
    },
    "rainfall_6h_mm": {
        "low": 30.0,
        "moderate": 65.0,
        "high": 115.0,
    },
    "rainfall_24h_mm": {
        "low": 64.5,      # IMD Heavy Rainfall threshold
        "moderate": 115.5, # IMD Very Heavy Rainfall threshold
        "high": 204.4,     # IMD Extremely Heavy Rainfall threshold
    },
    "river_discharge_m3s": {
        "warning": 800.0,
        "danger": 1800.0,
        "extreme": 3500.0,
    },
    "weights": {
        "rainfall_1h": 0.25,
        "rainfall_6h": 0.25,
        "rainfall_24h": 0.25,
        "river_discharge": 0.25,
    }
}


def calculate_risk(
    rainfall_1h_mm=None,
    rainfall_6h_mm=None,
    rainfall_24h_mm=None,
    river_discharge=None,
    previous_river_discharge=None,
    river_data_available=False,
):
    """
    Calculate composite hydrological flood risk index (0 to 100) and category.
    Returns:
        dict: {"risk_level": "LOW"|"MODERATE"|"HIGH"|"UNAVAILABLE", "risk_score": float|None}
    """
    if rainfall_1h_mm is None and not river_data_available:
        return {"risk_level": "UNAVAILABLE", "risk_score": None}

    sub_scores = []
    sub_weights = []

    # 1-hour rainfall score
    if rainfall_1h_mm is not None:
        if rainfall_1h_mm < 15.0:
            s_1h = (rainfall_1h_mm / 15.0) * 35.0
        elif rainfall_1h_mm < 35.0:
            s_1h = 35.0 + ((rainfall_1h_mm - 15.0) / 20.0) * 35.0
        else:
            s_1h = min(100.0, 70.0 + ((rainfall_1h_mm - 35.0) / 30.0) * 30.0)
        sub_scores.append(s_1h)
        sub_weights.append(0.25)

    # 6-hour rainfall score
    if rainfall_6h_mm is not None:
        if rainfall_6h_mm < 30.0:
            s_6h = (rainfall_6h_mm / 30.0) * 35.0
        elif rainfall_6h_mm < 65.0:
            s_6h = 35.0 + ((rainfall_6h_mm - 30.0) / 35.0) * 35.0
        else:
            s_6h = min(100.0, 70.0 + ((rainfall_6h_mm - 65.0) / 50.0) * 30.0)
        sub_scores.append(s_6h)
        sub_weights.append(0.25)

    # 24-hour rainfall score
    if rainfall_24h_mm is not None:
        if rainfall_24h_mm < 64.5:
            s_24h = (rainfall_24h_mm / 64.5) * 35.0
        elif rainfall_24h_mm < 115.5:
            s_24h = 35.0 + ((rainfall_24h_mm - 64.5) / 51.0) * 35.0
        else:
            s_24h = min(100.0, 70.0 + ((rainfall_24h_mm - 115.5) / 88.9) * 30.0)
        sub_scores.append(s_24h)
        sub_weights.append(0.25)

    # River discharge score
    if river_data_available and river_discharge is not None:
        w_thresh = RISK_THRESHOLDS["river_discharge_m3s"]["warning"]
        d_thresh = RISK_THRESHOLDS["river_discharge_m3s"]["danger"]
        if river_discharge < w_thresh:
            s_riv = (river_discharge / w_thresh) * 40.0
        elif river_discharge < d_thresh:
            s_riv = 40.0 + ((river_discharge - w_thresh) / (d_thresh - w_thresh)) * 30.0
        else:
            s_riv = min(100.0, 70.0 + ((river_discharge - d_thresh) / d_thresh) * 30.0)

        # Rate of rise surge penalty
        if previous_river_discharge is not None and river_discharge > previous_river_discharge:
            surge_rate = (river_discharge - previous_river_discharge) / max(1.0, previous_river_discharge)
            s_riv = min(100.0, s_riv + min(15.0, surge_rate * 25.0))

        sub_scores.append(s_riv)
        sub_weights.append(0.25)

    if not sub_scores:
        return {"risk_level": "UNAVAILABLE", "risk_score": None}

    # Normalize weights if some sensors are missing
    total_w = sum(sub_weights)
    composite_score = sum(s * (w / total_w) for s, w in zip(sub_scores, sub_weights))
    composite_score = round(composite_score, 1)

    if composite_score < 40.0:
        level = "LOW"
    elif composite_score < 70.0:
        level = "MODERATE"
    else:
        level = "HIGH"

    return {"risk_level": level, "risk_score": composite_score}
