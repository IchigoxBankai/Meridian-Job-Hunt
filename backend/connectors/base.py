"""Common connector interface, normalization helpers, and shared types."""

from __future__ import annotations

import hashlib
import re
from abc import ABC, abstractmethod
from dataclasses import asdict, dataclass, field
from typing import Any


def clean_str(val: Any) -> str:
    if val is None:
        return ""
    s = str(val).strip()
    return "" if s.lower() in {"nan", "none", "nat", "null"} else s


def normalize_text(text: str) -> str:
    s = re.sub(r"[^a-z0-9\s]", " ", (text or "").lower())
    s = re.sub(r"\s+", " ", s).strip()
    return s


def normalize_company(name: str) -> str:
    s = normalize_text(name)
    s = re.sub(r"\b(pvt|private|ltd|limited|inc|llc|corp|corporation|technologies|technology|services|solutions|india)\b", "", s)
    return re.sub(r"\s+", " ", s).strip() or normalize_text(name)


def infer_work_mode(title: str, location: str, description: str, is_remote: Any = None) -> str:
    if is_remote is True or str(is_remote).lower() == "true":
        return "remote"
    blob = f"{title} {location} {description[:700]}".lower()
    if "hybrid" in blob:
        return "hybrid"
    if any(k in blob for k in ("work from home", "wfh", "fully remote", "remote")):
        return "remote"
    if any(k in blob for k in ("on-site", "onsite", "work from office", "in-office", "wfo")):
        return "onsite"
    return "unknown"


def infer_employment_type(title: str, description: str, raw_type: str = "") -> str:
    blob = f"{raw_type} {title} {description[:500]}".lower()
    if "intern" in blob or "trainee" in blob:
        return "internship"
    if "freelance" in blob:
        return "freelance"
    if "temporary" in blob or "temp " in blob:
        return "temporary"
    if "part-time" in blob or "part time" in blob or "parttime" in blob:
        return "parttime"
    if "contract" in blob:
        return "contract"
    if "full-time" in blob or "full time" in blob or "fulltime" in blob:
        return "fulltime"
    return "unknown"


def format_salary(row: Any) -> tuple[str, float | None, float | None, str]:
    def _num(val: Any) -> float | None:
        s = clean_str(val)
        if not s:
            return None
        try:
            return float(s)
        except ValueError:
            return None

    min_amt = _num(row.get("min_amount"))
    max_amt = _num(row.get("max_amount"))
    currency = clean_str(row.get("currency")) or "INR"
    interval = clean_str(row.get("interval"))

    if min_amt is None and max_amt is None:
        return "", None, None, currency

    def _fmt(v: float) -> str:
        cur = currency.upper()
        if cur == "INR" and v >= 100000:
            return f"₹{v / 100000:.1f}L"
        sym = "₹" if cur == "INR" else ("$" if cur == "USD" else ("€" if cur == "EUR" else f"{cur} "))
        return f"{sym}{v:,.0f}"

    if min_amt is not None and max_amt is not None:
        txt = f"{_fmt(min_amt)} – {_fmt(max_amt)}"
    elif min_amt is not None:
        txt = f"From {_fmt(min_amt)}"
    else:
        txt = f"Up to {_fmt(max_amt)}"  # type: ignore[arg-type]

    if interval:
        txt += f" / {interval}"
    return txt, min_amt, max_amt, currency.upper()


def extract_experience_text(description: str, row: Any = None) -> str:
    if row is not None:
        min_exp = clean_str(row.get("experience_range") or "")
        if min_exp:
            return min_exp
    m = re.search(r"(\d+\s*(?:\+|to|-|–)\s*\d*\s*(?:years?|yrs?))", description or "", re.I)
    if m:
        return m.group(1).strip()
    if re.search(r"\bfreshers?\b|\bentry[- ]level\b", description or "", re.I):
        return "Fresher / Entry-level"
    return ""


@dataclass
class ConnectorQuery:
    keywords: list[str]
    location: str
    country: str = "India"
    employment_types: list[str] = field(default_factory=list)
    remote_only: bool = False
    posting_age_days: int = 7
    results_per_keyword: int = 12


@dataclass
class NormalizedJob:
    title: str
    company: str
    location: str
    primary_source: str
    original_url: str
    external_id: str = ""
    company_logo: str = ""
    work_mode: str = "unknown"
    employment_type: str = "unknown"
    experience_text: str = ""
    salary_text: str = ""
    salary_min: float | None = None
    salary_max: float | None = None
    salary_currency: str = "INR"
    description: str = ""
    posted_at: str = ""
    sources: list[dict[str, str]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        norm_title = normalize_text(self.title)
        norm_comp = normalize_company(self.company)
        norm_loc = normalize_text(self.location).split(" ")[0] if self.location else ""
        dedup_seed = f"{norm_comp}|{norm_title}|{norm_loc}"
        dedup_hash = hashlib.sha256(dedup_seed.encode("utf-8")).hexdigest()[:32]
        data = asdict(self)
        data["normalized_title"] = norm_title
        data["normalized_company"] = norm_comp
        data["dedup_hash"] = dedup_hash
        if not data["sources"]:
            data["sources"] = [
                {
                    "platform": self.primary_source,
                    "url": self.original_url,
                    "external_id": self.external_id,
                }
            ]
        return data


@dataclass
class ConnectorResult:
    source: str
    status: str  # "connected" | "partial" | "unavailable" | "requires_config"
    jobs: list[NormalizedJob] = field(default_factory=list)
    error: str = ""
    note: str = ""
    supported_filters: list[str] = field(default_factory=list)

    def status_dict(self) -> dict[str, Any]:
        return {
            "source": self.source,
            "status": self.status,
            "count": len(self.jobs),
            "error": self.error,
            "note": self.note,
            "supported_filters": self.supported_filters,
        }


class JobConnector(ABC):
    """Unified interface for all job-source integrations."""

    source_name: str
    supported_filters: list[str] = []

    @abstractmethod
    def search(self, query: ConnectorQuery) -> ConnectorResult:
        """Execute a live search and return normalized listings with truthful status."""
