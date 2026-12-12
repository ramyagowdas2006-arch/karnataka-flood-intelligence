from pathlib import Path
from runpy import run_path


# Keep this older entry point working, but use the single canonical script.
script_path = Path(__file__).resolve().parent / "src" / "rainfall_data.py"
run_path(str(script_path), run_name="__main__")