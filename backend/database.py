"""
SQLAlchemy + SQLite Database Configuration for Karnataka Disaster Intelligence Platform.
Database file: backend/disaster_intelligence.db
"""
import os
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
DEFAULT_DB_URL = "sqlite:///./disaster_platform.db"
SQLALCHEMY_DATABASE_URL = os.environ.get("DATABASE_URL", DEFAULT_DB_URL)

if SQLALCHEMY_DATABASE_URL.startswith("sqlite:///./"):
    rel_path = SQLALCHEMY_DATABASE_URL.replace("sqlite:///./", "", 1)
    DB_PATH = PROJECT_ROOT / rel_path
    SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"
else:
    DB_PATH = Path(SQLALCHEMY_DATABASE_URL.replace("sqlite:///", "", 1))

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
