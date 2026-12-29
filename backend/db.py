"""Multi-user SQLite persistence layer mirroring the Firestore collection architecture.

Collections modeled:
- users
- userPreferences
- resumes
- jobs
- jobMatches
- savedJobs
- jobTracking
- searchHistory
- notifications
- assistantMessages
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

ALLOWED_SOURCES = ("naukri", "linkedin", "indeed")
TRACKING_STATUSES = (
    "interested",
    "planning",
    "applied",
    "interview",
    "rejected",
    "offer",
    "not_interested",
)

DEFAULT_MATCH_WEIGHTS: dict[str, int] = {
    "skills": 30,
    "experience": 18,
    "title": 16,
    "education": 6,
    "location": 10,
    "employment_type": 7,
    "salary": 6,
    "work_arrangement": 7,
}

DEFAULT_PREFERENCES: dict[str, Any] = {
    "preferred_job_titles": [],
    "alternative_job_titles": [],
    "preferred_industries": [],
    "employment_types": ["fulltime", "internship"],
    "work_arrangements": ["remote", "hybrid", "onsite"],
    "preferred_cities": [],
    "preferred_states": [],
    "anywhere_in_india": False,
    "international_opportunities": False,
    "willing_to_relocate": True,
    "experience_level": "fresher",
    "min_experience_years": 0,
    "salary_min": None,
    "salary_max": None,
    "salary_currency": "INR",
    "salary_period": "annual",
    "salary_negotiable": True,
    "technical_skills": [],
    "programming_languages": [],
    "frameworks": [],
    "tools": [],
    "soft_skills": [],
    "certifications": [],
    "qualifications": [],
    "preferred_companies": [],
    "excluded_companies": [],
    "notice_period": "Immediate",
    "joining_availability": "Immediate",
    "job_posting_age_days": 7,
    "enabled_sources": ["naukri", "linkedin", "indeed"],
    "match_weights": DEFAULT_MATCH_WEIGHTS,
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def compute_profile_completion(user: dict[str, Any], prefs: dict[str, Any], has_resume: bool) -> dict[str, Any]:
    checks = [
        ("Full name", bool(user.get("full_name"))),
        ("Current location", bool(user.get("city") and user.get("country"))),
        ("Education details", bool(user.get("highest_qualification"))),
        ("Preferred job titles", bool(prefs.get("preferred_job_titles"))),
        ("Employment type", bool(prefs.get("employment_types"))),
        ("Work arrangement", bool(prefs.get("work_arrangements"))),
        ("Preferred locations", bool(prefs.get("preferred_cities") or prefs.get("anywhere_in_india"))),
        ("Experience level", bool(prefs.get("experience_level"))),
        (
            "Skills added",
            bool(
                prefs.get("technical_skills")
                or prefs.get("programming_languages")
                or prefs.get("frameworks")
            ),
        ),
        ("Resume uploaded", has_resume),
    ]
    done = sum(1 for _, ok in checks if ok)
    missing = [label for label, ok in checks if not ok]
    return {
        "percentage": round((done / len(checks)) * 100),
        "completed": done,
        "total": len(checks),
        "missing": missing,
    }


def _loads(raw: str | None, default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return default


class MeridianDB:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self._init_schema()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self.connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    email TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    full_name TEXT DEFAULT '',
                    phone TEXT DEFAULT '',
                    city TEXT DEFAULT '',
                    state TEXT DEFAULT '',
                    country TEXT DEFAULT 'India',
                    employment_status TEXT DEFAULT '',
                    highest_qualification TEXT DEFAULT '',
                    college TEXT DEFAULT '',
                    graduation_year TEXT DEFAULT '',
                    onboarding_completed INTEGER DEFAULT 0,
                    onboarding_step INTEGER DEFAULT 1,
                    profile_version INTEGER DEFAULT 1,
                    gemini_api_key_enc TEXT DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS password_resets (
                    token TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    expires_at INTEGER NOT NULL,
                    used INTEGER DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS user_preferences (
                    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                    data_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS resumes (
                    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                    original_filename TEXT NOT NULL,
                    stored_path TEXT NOT NULL,
                    mime_type TEXT DEFAULT 'application/pdf',
                    file_size INTEGER DEFAULT 0,
                    extracted_text TEXT DEFAULT '',
                    analysis_json TEXT DEFAULT '{}',
                    ai_summary TEXT DEFAULT '',
                    analysis_status TEXT DEFAULT 'pending',
                    uploaded_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY,
                    dedup_hash TEXT NOT NULL UNIQUE,
                    title TEXT NOT NULL,
                    normalized_title TEXT NOT NULL,
                    company TEXT NOT NULL,
                    normalized_company TEXT NOT NULL,
                    company_logo TEXT DEFAULT '',
                    location TEXT DEFAULT '',
                    work_mode TEXT DEFAULT 'unknown',
                    employment_type TEXT DEFAULT 'unknown',
                    experience_text TEXT DEFAULT '',
                    salary_text TEXT DEFAULT '',
                    salary_min REAL,
                    salary_max REAL,
                    salary_currency TEXT DEFAULT 'INR',
                    description TEXT DEFAULT '',
                    description_hash TEXT DEFAULT '',
                    primary_source TEXT NOT NULL,
                    sources_json TEXT NOT NULL,
                    original_url TEXT NOT NULL,
                    external_id TEXT DEFAULT '',
                    posted_at TEXT DEFAULT '',
                    discovered_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_jobs_norm ON jobs(normalized_company, normalized_title);
                CREATE INDEX IF NOT EXISTS idx_jobs_source ON jobs(primary_source);
                CREATE INDEX IF NOT EXISTS idx_jobs_posted ON jobs(posted_at DESC);

                CREATE TABLE IF NOT EXISTS job_matches (
                    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
                    profile_version INTEGER NOT NULL,
                    desc_hash TEXT NOT NULL,
                    match_score INTEGER NOT NULL,
                    recommendation TEXT NOT NULL,
                    match_source TEXT NOT NULL DEFAULT 'ai',
                    why_matches TEXT DEFAULT '',
                    matched_skills_json TEXT DEFAULT '[]',
                    missing_skills_json TEXT DEFAULT '[]',
                    concerns_json TEXT DEFAULT '[]',
                    breakdown_json TEXT DEFAULT '{}',
                    search_id TEXT DEFAULT '',
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (user_id, job_id)
                );

                CREATE INDEX IF NOT EXISTS idx_matches_user_score ON job_matches(user_id, match_score DESC);

                CREATE TABLE IF NOT EXISTS saved_jobs (
                    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
                    notes TEXT DEFAULT '',
                    viewed INTEGER DEFAULT 0,
                    applied_externally INTEGER DEFAULT 0,
                    saved_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (user_id, job_id)
                );

                CREATE TABLE IF NOT EXISTS job_tracking (
                    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
                    status TEXT NOT NULL,
                    notes TEXT DEFAULT '',
                    applied_date TEXT DEFAULT '',
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (user_id, job_id)
                );

                CREATE TABLE IF NOT EXISTS search_history (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    status TEXT NOT NULL,
                    stage TEXT NOT NULL,
                    events_json TEXT NOT NULL,
                    query_params_json TEXT NOT NULL,
                    source_statuses_json TEXT NOT NULL,
                    total_found INTEGER DEFAULT 0,
                    unique_count INTEGER DEFAULT 0,
                    new_count INTEGER DEFAULT 0,
                    strong_count INTEGER DEFAULT 0,
                    error TEXT DEFAULT '',
                    started_at TEXT NOT NULL,
                    finished_at TEXT DEFAULT ''
                );

                CREATE INDEX IF NOT EXISTS idx_search_user ON search_history(user_id, started_at DESC);

                CREATE TABLE IF NOT EXISTS notifications (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    kind TEXT NOT NULL,
                    title TEXT NOT NULL,
                    message TEXT NOT NULL,
                    dedup_key TEXT DEFAULT '',
                    is_read INTEGER DEFAULT 0,
                    created_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, created_at DESC);

                CREATE TABLE IF NOT EXISTS assistant_messages (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    job_id TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_chat_user ON assistant_messages(user_id, created_at ASC);
                """
            )
            # Lightweight migration for existing databases created before BYOK support
            cols = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
            if "gemini_api_key_enc" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN gemini_api_key_enc TEXT DEFAULT ''")

    # ---------- Users & Auth ----------
    def create_user(self, email: str, password_hash: str, full_name: str = "") -> dict[str, Any]:
        uid = uuid.uuid4().hex
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO users (id, email, password_hash, full_name, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (uid, email.strip().lower(), password_hash, full_name.strip(), now, now),
            )
            conn.execute(
                "INSERT INTO user_preferences (user_id, data_json, updated_at) VALUES (?, ?, ?)",
                (uid, json.dumps(DEFAULT_PREFERENCES), now),
            )
        return self.get_user(uid)  # type: ignore[return-value]

    def get_user_by_email(self, email: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
        return dict(row) if row else None

    def get_user(self, user_id: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None

    def public_user(self, user_id: str) -> dict[str, Any] | None:
        u = self.get_user(user_id)
        if not u:
            return None
        u.pop("password_hash", None)
        u["has_gemini_key"] = bool(u.pop("gemini_api_key_enc", ""))
        u["onboarding_completed"] = bool(u.get("onboarding_completed"))
        return u

    def set_user_gemini_key(self, user_id: str, encrypted_key: str) -> None:
        with self.connect() as conn:
            conn.execute(
                "UPDATE users SET gemini_api_key_enc = ?, updated_at = ? WHERE id = ?",
                (encrypted_key, utc_now_iso(), user_id),
            )

    def get_user_gemini_key_enc(self, user_id: str) -> str:
        with self.connect() as conn:
            row = conn.execute("SELECT gemini_api_key_enc FROM users WHERE id = ?", (user_id,)).fetchone()
        return str(row["gemini_api_key_enc"] or "") if row else ""

    def update_user(self, user_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {
            "full_name",
            "phone",
            "city",
            "state",
            "country",
            "employment_status",
            "highest_qualification",
            "college",
            "graduation_year",
            "onboarding_completed",
            "onboarding_step",
        }
        sets: list[str] = ["profile_version = profile_version + 1", "updated_at = ?"]
        vals: list[Any] = [utc_now_iso()]
        for k, v in updates.items():
            if k in allowed:
                sets.append(f"{k} = ?")
                vals.append(int(bool(v)) if k == "onboarding_completed" else v)
        vals.append(user_id)
        with self.connect() as conn:
            conn.execute(f"UPDATE users SET {', '.join(sets)} WHERE id = ?", vals)
        return self.public_user(user_id)

    def update_password(self, user_id: str, password_hash: str) -> None:
        with self.connect() as conn:
            conn.execute(
                "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
                (password_hash, utc_now_iso(), user_id),
            )

    def delete_user(self, user_id: str) -> None:
        with self.connect() as conn:
            conn.execute("DELETE FROM users WHERE id = ?", (user_id,))

    def create_password_reset(self, user_id: str, expires_at: int) -> str:
        token = uuid.uuid4().hex
        with self.connect() as conn:
            conn.execute(
                "INSERT INTO password_resets (token, user_id, expires_at, used) VALUES (?, ?, ?, 0)",
                (token, user_id, expires_at),
            )
        return token

    def consume_password_reset(self, token: str, now_ts: int) -> str | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT user_id, expires_at, used FROM password_resets WHERE token = ?", (token,)
            ).fetchone()
            if not row or row["used"] or int(row["expires_at"]) < now_ts:
                return None
            conn.execute("UPDATE password_resets SET used = 1 WHERE token = ?", (token,))
            return str(row["user_id"])

    # ---------- Preferences ----------
    def get_preferences(self, user_id: str) -> dict[str, Any]:
        with self.connect() as conn:
            row = conn.execute("SELECT data_json FROM user_preferences WHERE user_id = ?", (user_id,)).fetchone()
        raw = _loads(row["data_json"] if row else "{}", {})
        merged = {**DEFAULT_PREFERENCES, **raw}
        merged["enabled_sources"] = [s for s in merged.get("enabled_sources", []) if s in ALLOWED_SOURCES] or list(ALLOWED_SOURCES)
        merged["match_weights"] = {**DEFAULT_MATCH_WEIGHTS, **(merged.get("match_weights") or {})}
        return merged

    def save_preferences(self, user_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        current = self.get_preferences(user_id)
        for k in DEFAULT_PREFERENCES:
            if k in updates and updates[k] is not None:
                current[k] = updates[k]
        # Allow explicitly clearing salary min/max
        for nullable_k in ("salary_min", "salary_max"):
            if nullable_k in updates:
                current[nullable_k] = updates[nullable_k]
        current["enabled_sources"] = [s for s in current.get("enabled_sources", []) if s in ALLOWED_SOURCES] or list(ALLOWED_SOURCES)
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO user_preferences (user_id, data_json, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at
                """,
                (user_id, json.dumps(current), now),
            )
            conn.execute(
                "UPDATE users SET profile_version = profile_version + 1, updated_at = ? WHERE id = ?",
                (now, user_id),
            )
        return self.get_preferences(user_id)

    def get_all_skills(self, user_id: str) -> list[str]:
        prefs = self.get_preferences(user_id)
        combined = (
            list(prefs.get("technical_skills", []))
            + list(prefs.get("programming_languages", []))
            + list(prefs.get("frameworks", []))
            + list(prefs.get("tools", []))
        )
        seen: set[str] = set()
        out: list[str] = []
        for s in combined:
            key = s.strip().lower()
            if key and key not in seen:
                seen.add(key)
                out.append(s.strip())
        return out

    # ---------- Resumes ----------
    def save_resume(
        self,
        user_id: str,
        *,
        original_filename: str,
        stored_path: str,
        mime_type: str,
        file_size: int,
        extracted_text: str,
        analysis: dict[str, Any],
        ai_summary: str,
        analysis_status: str,
    ) -> dict[str, Any]:
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO resumes (
                    user_id, original_filename, stored_path, mime_type, file_size,
                    extracted_text, analysis_json, ai_summary, analysis_status, uploaded_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    original_filename = excluded.original_filename,
                    stored_path = excluded.stored_path,
                    mime_type = excluded.mime_type,
                    file_size = excluded.file_size,
                    extracted_text = excluded.extracted_text,
                    analysis_json = excluded.analysis_json,
                    ai_summary = excluded.ai_summary,
                    analysis_status = excluded.analysis_status,
                    uploaded_at = excluded.uploaded_at,
                    updated_at = excluded.updated_at
                """,
                (
                    user_id,
                    original_filename,
                    stored_path,
                    mime_type,
                    file_size,
                    extracted_text,
                    json.dumps(analysis),
                    ai_summary,
                    analysis_status,
                    now,
                    now,
                ),
            )
            conn.execute(
                "UPDATE users SET profile_version = profile_version + 1, updated_at = ? WHERE id = ?",
                (now, user_id),
            )
        return self.get_resume(user_id, include_text=True)  # type: ignore[return-value]

    def update_resume_analysis(self, user_id: str, analysis: dict[str, Any], ai_summary: str, status: str) -> dict[str, Any] | None:
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                """
                UPDATE resumes
                SET analysis_json = ?, ai_summary = ?, analysis_status = ?, updated_at = ?
                WHERE user_id = ?
                """,
                (json.dumps(analysis), ai_summary, status, now, user_id),
            )
            conn.execute(
                "UPDATE users SET profile_version = profile_version + 1, updated_at = ? WHERE id = ?",
                (now, user_id),
            )
        return self.get_resume(user_id, include_text=True)

    def get_resume(self, user_id: str, *, include_text: bool = False) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM resumes WHERE user_id = ?", (user_id,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["analysis"] = _loads(d.pop("analysis_json", "{}"), {})
        d["has_file"] = Path(d["stored_path"]).exists() if d.get("stored_path") else False
        if not include_text:
            d["extracted_preview"] = (d.get("extracted_text") or "")[:1200]
            d.pop("extracted_text", None)
        return d

    def delete_resume(self, user_id: str) -> str | None:
        with self.connect() as conn:
            row = conn.execute("SELECT stored_path FROM resumes WHERE user_id = ?", (user_id,)).fetchone()
            path = str(row["stored_path"]) if row else None
            conn.execute("DELETE FROM resumes WHERE user_id = ?", (user_id,))
            conn.execute(
                "UPDATE users SET profile_version = profile_version + 1, updated_at = ? WHERE id = ?",
                (utc_now_iso(), user_id),
            )
        return path

    # ---------- Jobs & Deduplication ----------
    @staticmethod
    def desc_hash(text: str) -> str:
        return hashlib.sha256((text or "").strip().encode("utf-8")).hexdigest()[:16]

    def upsert_consolidated_job(self, job: dict[str, Any]) -> tuple[str, bool]:
        """Insert or update a normalized (already deduplicated) job listing."""
        dedup_hash = job["dedup_hash"]
        now = utc_now_iso()
        d_hash = self.desc_hash(job.get("description", ""))
        sources_list = job.get("sources") or [
            {"platform": job["primary_source"], "url": job["original_url"], "external_id": job.get("external_id", "")}
        ]
        with self.connect() as conn:
            existing = conn.execute("SELECT id, sources_json, description FROM jobs WHERE dedup_hash = ?", (dedup_hash,)).fetchone()
            if existing:
                old_sources = _loads(existing["sources_json"], [])
                seen = {(s.get("platform"), s.get("url")) for s in old_sources}
                for s in sources_list:
                    key = (s.get("platform"), s.get("url"))
                    if key not in seen:
                        old_sources.append(s)
                        seen.add(key)
                best_desc = job.get("description", "")
                if len(existing["description"] or "") > len(best_desc):
                    best_desc = existing["description"]
                    d_hash = self.desc_hash(best_desc)
                conn.execute(
                    """
                    UPDATE jobs
                    SET sources_json = ?,
                        description = ?,
                        description_hash = ?,
                        salary_text = CASE WHEN ? != '' THEN ? ELSE salary_text END,
                        posted_at = CASE WHEN ? != '' THEN ? ELSE posted_at END,
                        updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        json.dumps(old_sources),
                        best_desc,
                        d_hash,
                        job.get("salary_text", ""),
                        job.get("salary_text", ""),
                        job.get("posted_at", ""),
                        job.get("posted_at", ""),
                        now,
                        existing["id"],
                    ),
                )
                return str(existing["id"]), False

            job_id = uuid.uuid4().hex
            conn.execute(
                """
                INSERT INTO jobs (
                    id, dedup_hash, title, normalized_title, company, normalized_company,
                    company_logo, location, work_mode, employment_type, experience_text,
                    salary_text, salary_min, salary_max, salary_currency,
                    description, description_hash, primary_source, sources_json,
                    original_url, external_id, posted_at, discovered_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    job_id,
                    dedup_hash,
                    job["title"],
                    job["normalized_title"],
                    job["company"],
                    job["normalized_company"],
                    job.get("company_logo", ""),
                    job.get("location", ""),
                    job.get("work_mode", "unknown"),
                    job.get("employment_type", "unknown"),
                    job.get("experience_text", ""),
                    job.get("salary_text", ""),
                    job.get("salary_min"),
                    job.get("salary_max"),
                    job.get("salary_currency", "INR"),
                    job.get("description", ""),
                    d_hash,
                    job["primary_source"],
                    json.dumps(sources_list),
                    job["original_url"],
                    job.get("external_id", ""),
                    job.get("posted_at", ""),
                    now,
                    now,
                ),
            )
            return job_id, True

    def get_cached_match(self, user_id: str, job_id: str, profile_version: int, desc_hash: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT * FROM job_matches
                WHERE user_id = ? AND job_id = ? AND profile_version = ? AND desc_hash = ?
                """,
                (user_id, job_id, profile_version, desc_hash),
            ).fetchone()
        return self._match_to_dict(row) if row else None

    def save_job_match(
        self,
        user_id: str,
        job_id: str,
        *,
        profile_version: int,
        desc_hash: str,
        match_score: int,
        recommendation: str,
        match_source: str,
        why_matches: str,
        matched_skills: list[str],
        missing_skills: list[str],
        concerns: list[str],
        breakdown: dict[str, int],
        search_id: str = "",
    ) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO job_matches (
                    user_id, job_id, profile_version, desc_hash, match_score,
                    recommendation, match_source, why_matches, matched_skills_json,
                    missing_skills_json, concerns_json, breakdown_json, search_id, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, job_id) DO UPDATE SET
                    profile_version = excluded.profile_version,
                    desc_hash = excluded.desc_hash,
                    match_score = excluded.match_score,
                    recommendation = excluded.recommendation,
                    match_source = excluded.match_source,
                    why_matches = excluded.why_matches,
                    matched_skills_json = excluded.matched_skills_json,
                    missing_skills_json = excluded.missing_skills_json,
                    concerns_json = excluded.concerns_json,
                    breakdown_json = excluded.breakdown_json,
                    search_id = excluded.search_id,
                    created_at = excluded.created_at
                """,
                (
                    user_id,
                    job_id,
                    profile_version,
                    desc_hash,
                    max(0, min(100, int(match_score))),
                    recommendation,
                    match_source,
                    why_matches,
                    json.dumps(matched_skills),
                    json.dumps(missing_skills),
                    json.dumps(concerns),
                    json.dumps(breakdown),
                    search_id,
                    utc_now_iso(),
                ),
            )

    def get_job_for_user(self, user_id: str, job_id: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT j.*,
                       m.match_score, m.recommendation, m.match_source, m.why_matches,
                       m.matched_skills_json, m.missing_skills_json, m.concerns_json, m.breakdown_json,
                       s.job_id AS is_saved_id, s.notes AS saved_notes, s.viewed AS is_viewed, s.applied_externally,
                       t.status AS tracking_status, t.notes AS tracking_notes, t.applied_date AS tracking_date
                FROM jobs j
                LEFT JOIN job_matches m ON m.job_id = j.id AND m.user_id = ?
                LEFT JOIN saved_jobs s ON s.job_id = j.id AND s.user_id = ?
                LEFT JOIN job_tracking t ON t.job_id = j.id AND t.user_id = ?
                WHERE j.id = ?
                """,
                (user_id, user_id, user_id, job_id),
            ).fetchone()
        return self._joined_job_to_dict(row) if row else None

    def list_jobs_for_user(self, user_id: str, *, saved_only: bool = False, tracked_only: bool = False, limit: int = 400) -> list[dict[str, Any]]:
        joins = """
            FROM jobs j
            LEFT JOIN job_matches m ON m.job_id = j.id AND m.user_id = ?
            LEFT JOIN saved_jobs s ON s.job_id = j.id AND s.user_id = ?
            LEFT JOIN job_tracking t ON t.job_id = j.id AND t.user_id = ?
        """
        where = "WHERE m.user_id = ?"
        if saved_only:
            where = "WHERE s.user_id = ?"
        elif tracked_only:
            where = "WHERE t.user_id = ?"
        sql = f"""
            SELECT j.*,
                   m.match_score, m.recommendation, m.match_source, m.why_matches,
                   m.matched_skills_json, m.missing_skills_json, m.concerns_json, m.breakdown_json,
                   s.job_id AS is_saved_id, s.notes AS saved_notes, s.viewed AS is_viewed,
                   s.applied_externally, s.saved_at,
                   t.status AS tracking_status, t.notes AS tracking_notes, t.applied_date AS tracking_date, t.updated_at AS tracking_updated_at
            {joins}
            {where}
            ORDER BY COALESCE(m.match_score, 0) DESC, j.discovered_at DESC
            LIMIT ?
        """
        with self.connect() as conn:
            rows = conn.execute(sql, (user_id, user_id, user_id, user_id, limit)).fetchall()
        return [self._joined_job_to_dict(r) for r in rows]

    # ---------- Saved Jobs ----------
    def save_job(self, user_id: str, job_id: str, notes: str = "") -> None:
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO saved_jobs (user_id, job_id, notes, saved_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(user_id, job_id) DO UPDATE SET notes = CASE WHEN ? != '' THEN ? ELSE notes END, updated_at = ?
                """,
                (user_id, job_id, notes, now, now, notes, notes, now),
            )

    def update_saved_job(self, user_id: str, job_id: str, *, notes: str | None = None, viewed: bool | None = None, applied_externally: bool | None = None) -> None:
        sets: list[str] = ["updated_at = ?"]
        vals: list[Any] = [utc_now_iso()]
        if notes is not None:
            sets.append("notes = ?")
            vals.append(notes)
        if viewed is not None:
            sets.append("viewed = ?")
            vals.append(int(viewed))
        if applied_externally is not None:
            sets.append("applied_externally = ?")
            vals.append(int(applied_externally))
        vals.extend([user_id, job_id])
        with self.connect() as conn:
            conn.execute(f"UPDATE saved_jobs SET {', '.join(sets)} WHERE user_id = ? AND job_id = ?", vals)

    def unsave_job(self, user_id: str, job_id: str) -> None:
        with self.connect() as conn:
            conn.execute("DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?", (user_id, job_id))

    # ---------- Job Tracking ----------
    def upsert_tracking(self, user_id: str, job_id: str, status: str, notes: str | None = None, applied_date: str | None = None) -> None:
        if status not in TRACKING_STATUSES:
            raise ValueError(f"Invalid tracking status: {status}")
        now = utc_now_iso()
        with self.connect() as conn:
            existing = conn.execute(
                "SELECT notes, applied_date FROM job_tracking WHERE user_id = ? AND job_id = ?",
                (user_id, job_id),
            ).fetchone()
            final_notes = notes if notes is not None else (existing["notes"] if existing else "")
            final_date = applied_date if applied_date is not None else (
                existing["applied_date"] if existing else (now[:10] if status == "applied" else "")
            )
            conn.execute(
                """
                INSERT INTO job_tracking (user_id, job_id, status, notes, applied_date, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, job_id) DO UPDATE SET
                    status = excluded.status,
                    notes = excluded.notes,
                    applied_date = excluded.applied_date,
                    updated_at = excluded.updated_at
                """,
                (user_id, job_id, status, final_notes, final_date, now),
            )

    def delete_tracking(self, user_id: str, job_id: str) -> None:
        with self.connect() as conn:
            conn.execute("DELETE FROM job_tracking WHERE user_id = ? AND job_id = ?", (user_id, job_id))

    # ---------- Search History ----------
    def create_search(self, user_id: str, query_params: dict[str, Any]) -> str:
        sid = uuid.uuid4().hex
        now = utc_now_iso()
        initial_event = [{"stage": "Understanding your profile...", "status": "active", "ts": now}]
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO search_history (
                    id, user_id, status, stage, events_json, query_params_json, source_statuses_json, started_at
                ) VALUES (?, ?, 'running', 'Understanding your profile...', ?, ?, '{}', ?)
                """,
                (sid, user_id, json.dumps(initial_event), json.dumps(query_params), now),
            )
        return sid

    def update_search(self, search_id: str, **fields: Any) -> None:
        allowed = {
            "status",
            "stage",
            "events_json",
            "source_statuses_json",
            "total_found",
            "unique_count",
            "new_count",
            "strong_count",
            "error",
            "finished_at",
        }
        sets: list[str] = []
        vals: list[Any] = []
        for k, v in fields.items():
            if k in allowed:
                sets.append(f"{k} = ?")
                vals.append(v)
        if not sets:
            return
        vals.append(search_id)
        with self.connect() as conn:
            conn.execute(f"UPDATE search_history SET {', '.join(sets)} WHERE id = ?", vals)

    def get_search(self, user_id: str, search_id: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM search_history WHERE id = ? AND user_id = ?", (search_id, user_id)
            ).fetchone()
        return self._search_to_dict(row) if row else None

    def get_latest_search(self, user_id: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM search_history WHERE user_id = ? ORDER BY started_at DESC LIMIT 1", (user_id,)
            ).fetchone()
        return self._search_to_dict(row) if row else None

    def list_searches(self, user_id: str, limit: int = 10) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM search_history WHERE user_id = ? ORDER BY started_at DESC LIMIT ?",
                (user_id, limit),
            ).fetchall()
        return [self._search_to_dict(r) for r in rows]

    # ---------- Notifications ----------
    def add_notification(self, user_id: str, kind: str, title: str, message: str, dedup_key: str = "") -> None:
        with self.connect() as conn:
            if dedup_key:
                exists = conn.execute(
                    "SELECT id FROM notifications WHERE user_id = ? AND dedup_key = ?", (user_id, dedup_key)
                ).fetchone()
                if exists:
                    return
            conn.execute(
                """
                INSERT INTO notifications (id, user_id, kind, title, message, dedup_key, is_read, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (uuid.uuid4().hex, user_id, kind, title, message, dedup_key, utc_now_iso()),
            )

    def list_notifications(self, user_id: str, limit: int = 30) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
                (user_id, limit),
            ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["is_read"] = bool(d["is_read"])
            out.append(d)
        return out

    def mark_notifications_read(self, user_id: str, notif_id: str | None = None) -> None:
        with self.connect() as conn:
            if notif_id:
                conn.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND id = ?", (user_id, notif_id))
            else:
                conn.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (user_id,))

    # ---------- AI Assistant Chat ----------
    def add_assistant_message(self, user_id: str, role: str, content: str, job_id: str = "") -> dict[str, Any]:
        mid = uuid.uuid4().hex
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                "INSERT INTO assistant_messages (id, user_id, role, content, job_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (mid, user_id, role, content, job_id, now),
            )
        return {"id": mid, "role": role, "content": content, "job_id": job_id, "created_at": now}

    def list_assistant_messages(self, user_id: str, limit: int = 60) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT id, role, content, job_id, created_at FROM assistant_messages WHERE user_id = ? ORDER BY created_at ASC LIMIT ?",
                (user_id, limit),
            ).fetchall()
        return [dict(r) for r in rows]

    def clear_assistant_messages(self, user_id: str) -> None:
        with self.connect() as conn:
            conn.execute("DELETE FROM assistant_messages WHERE user_id = ?", (user_id,))

    # ---------- Row Mappers ----------
    def _match_to_dict(self, row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        d["matched_skills"] = _loads(d.pop("matched_skills_json", "[]"), [])
        d["missing_skills"] = _loads(d.pop("missing_skills_json", "[]"), [])
        d["concerns"] = _loads(d.pop("concerns_json", "[]"), [])
        d["breakdown"] = _loads(d.pop("breakdown_json", "{}"), {})
        return d

    def _joined_job_to_dict(self, row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        d["sources"] = _loads(d.pop("sources_json", "[]"), [])
        d["matched_skills"] = _loads(d.pop("matched_skills_json", "[]"), [])
        d["missing_skills"] = _loads(d.pop("missing_skills_json", "[]"), [])
        d["concerns"] = _loads(d.pop("concerns_json", "[]"), [])
        d["breakdown"] = _loads(d.pop("breakdown_json", "{}"), {})
        d["is_saved"] = bool(d.pop("is_saved_id", None))
        d["is_viewed"] = bool(d.get("is_viewed") or 0)
        d["applied_externally"] = bool(d.get("applied_externally") or 0)
        d["match_score"] = int(d["match_score"]) if d.get("match_score") is not None else 0
        d["recommendation"] = d.get("recommendation") or "Partial Match"
        d["match_source"] = d.get("match_source") or "heuristic"
        d["why_matches"] = d.get("why_matches") or ""
        return d

    def _search_to_dict(self, row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        d["events"] = _loads(d.pop("events_json", "[]"), [])
        d["query_params"] = _loads(d.pop("query_params_json", "{}"), {})
        d["source_statuses"] = _loads(d.pop("source_statuses_json", "{}"), {})
        return d
