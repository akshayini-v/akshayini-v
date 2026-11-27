"""Request bodies (validated by Pydantic before they reach the services)."""
from __future__ import annotations

import re
from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")
REF_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$")


def _email(v: str) -> str:
    v = v.strip().lower()
    if not EMAIL_RE.match(v) or len(v) > 254:
        raise ValueError("Enter a valid email address.")
    return v


def _clean(v: str) -> str:
    # strip control characters and surrounding spaces from free text
    return re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", v).strip()


class RegisterHospital(BaseModel):
    hospital_name: str = Field(min_length=2, max_length=120)
    city: str = Field(default="", max_length=80)
    admin_name: str = Field(min_length=2, max_length=80)
    email: str
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def v_email(cls, v): return _email(v)

    @field_validator("hospital_name", "city", "admin_name")
    @classmethod
    def v_clean(cls, v): return _clean(v)


class Login(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    email: str
    role: Literal["admin", "doctor", "staff"]
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def v_email(cls, v): return _email(v)

    @field_validator("full_name")
    @classmethod
    def v_clean(cls, v): return _clean(v)


class UserUpdate(BaseModel):
    is_active: Optional[bool] = None
    role: Optional[Literal["admin", "doctor", "staff"]] = None


class PatientCreate(BaseModel):
    reference_id: str
    sex: Literal["female", "male", "other", "unspecified"] = "unspecified"
    birth_year: Optional[int] = Field(default=None, ge=1900, le=2100)
    notes: str = Field(default="", max_length=500)

    @field_validator("reference_id")
    @classmethod
    def _ref(cls, v: str) -> str:
        v = v.strip().upper()
        if not REF_RE.match(v):
            raise ValueError("Reference ID must be 3 to 32 letters, numbers, '-' or '_' (no names or personal data).")
        return v

    @field_validator("notes")
    @classmethod
    def v_notes(cls, v): return _clean(v)

    @field_validator("birth_year")
    @classmethod
    def _by(cls, v):
        if v is not None and v > date.today().year:
            raise ValueError("Birth year cannot be in the future.")
        return v


class Factors(BaseModel):
    """The eight screening factors. Range checks with friendly messages happen in ml.predictor.validate."""
    pregnancies: float
    glucose: float
    blood_pressure: float
    skin_thickness: float
    insulin: float
    bmi: float
    pedigree: float
    age: float


class AssessmentCreate(BaseModel):
    factors: Factors
    assessed_on: Optional[date] = None     # visit date; defaults to today, cannot be in the future
    notes: str = Field(default="", max_length=1000)

    @field_validator("notes")
    @classmethod
    def v_notes(cls, v): return _clean(v)
