"""
Configuration and data path resolvers for state-level telemetry in India Flood Intelligence.
"""
from pathlib import Path

DEFAULT_STATES = ["Karnataka"]

def state_data_path(project_root: Path, state: str, kind: str):
    """
    Find telemetry CSV for a given state and kind ('rainfall' or 'river').
    """
    clean_state = state.strip().lower().replace(" ", "_")
    p1 = project_root / "data" / f"{clean_state}_{kind}.csv"
    if p1.is_file():
        return p1
    p2 = project_root / "data" / f"{kind}.csv"
    if p2.is_file():
        return p2
    return None


def connected_states(project_root: Path, kind: str):
    """
    Return list of states with available data files.
    """
    available = []
    for s in DEFAULT_STATES:
        if state_data_path(project_root, s, kind) is not None:
            available.append(s)
    return available
