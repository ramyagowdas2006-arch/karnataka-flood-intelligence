"""
Pydantic Schemas for FastAPI Request/Response Validation.
"""
from typing import Optional, List
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=6)
    full_name: str = Field(min_length=2)
    role: str = "Monitoring operator"
    agency: str = "Karnataka State Disaster Management Authority"


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    agency: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


class RiskLogCreate(BaseModel):
    station_name: str
    district: str
    rainfall_1h_mm: Optional[float] = None
    rainfall_6h_mm: Optional[float] = None
    rainfall_24h_mm: Optional[float] = None
    discharge_m3s: Optional[float] = None
    previous_discharge_m3s: Optional[float] = None
    notes: Optional[str] = None


class RiskLogResponse(BaseModel):
    id: int
    station_name: str
    district: str
    risk_level: str
    risk_score: Optional[float] = None
    rainfall_1h_mm: Optional[float] = None
    rainfall_6h_mm: Optional[float] = None
    rainfall_24h_mm: Optional[float] = None
    discharge_m3s: Optional[float] = None
    evaluated_by: str
    notes: Optional[str] = None
    created_at: str


class SyncResponse(BaseModel):
    status: str
    synced_count: int
    message: str
    timestamp_ist: str
    records: Optional[List[dict]] = None
