"""Meridian — FastAPI REST API for AI-Powered Job Discovery."""

from __future__ import annotations

import json
import logging
import re
import shutil
import threading
import time
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.ai_service import (
    analyze_resume_with_ai,
    chat_with_assistant,
    generate_search_queries,
    match_job_with_ai,
)
from backend.config import Settings, load_settings
from backend.connectors import ConnectorQuery, deduplicate_jobs, run_all_connectors
from backend.db import (
    ALLOWED_SOURCES,
    DEFAULT_MATCH_WEIGHTS,
    TRACKING_STATUSES,
    MeridianDB,
    compute_profile_completion,
    utc_now_iso,
)
from backend.resume_parser import extract_resume_text
from backend.security import (
    create_session_token,
    decrypt_secret,
    encrypt_secret,
    hash_password,
    mask_api_key,
    verify_password,
    verify_session_token,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="Meridian Job Discovery API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_active_searches: dict[str, str] = {}
_search_lock = threading.Lock()


def _ctx() -> tuple[Settings, MeridianDB]:
    s = load_settings()
    return s, MeridianDB(s.db_path)


def _user_gemini_key(settings: Settings, db: MeridianDB, user_id: str) -> str:
    """Resolve ONLY this user's encrypted BYOK Gemini key.
    Never shares the host's key unless ALLOW_GLOBAL_GEMINI_KEY=true explicitly.
    """
    enc = db.get_user_gemini_key_enc(user_id)
    if enc:
        decrypted = decrypt_secret(enc, settings.app_secret)
        if decrypted:
            return decrypted
    if settings.allow_global_gemini_key and settings.gemini_api_key and settings.gemini_api_key != "your_gemini_api_key_here":
        return settings.gemini_api_key
    return ""


def _current_user(
    authorization: str | None = Header(default=None),
    token: str | None = Query(default=None),
) -> dict[str, Any]:
    raw_tok = ""
    if authorization and authorization.lower().startswith("bearer "):
        raw_tok = authorization[7:].strip()
    elif token:
        raw_tok = token.strip()
    if not raw_tok:
        raise HTTPException(status_code=401, detail="Authentication required.")

    settings, db = _ctx()
    payload = verify_session_token(raw_tok, settings.app_secret)
    if not payload:
        raise HTTPException(status_code=401, detail="Session expired or invalid. Please log in again.")
    user = db.public_user(str(payload["uid"]))
    if not user:
        raise HTTPException(status_code=401, detail="Account no longer exists.")
    return user


# ---------- Schemas ----------
class SignupPayload(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=6, max_length=200)


class LoginPayload(BaseModel):
    email: str
    password: str


class ForgotPasswordPayload(BaseModel):
    email: str


class ResetPasswordPayload(BaseModel):
    token: str
    new_password: str = Field(min_length=6, max_length=200)


class ChangePasswordPayload(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6, max_length=200)


class ProfileUpdatePayload(BaseModel):
    user: dict[str, Any] = Field(default_factory=dict)
    preferences: dict[str, Any] = Field(default_factory=dict)


class ResumeAnalysisPayload(BaseModel):
    analysis: dict[str, Any]
    ai_summary: str = ""


class SaveJobPayload(BaseModel):
    notes: str = ""


class UpdateSavedPayload(BaseModel):
    notes: str | None = None
    viewed: bool | None = None
    applied_externally: bool | None = None


class TrackingPayload(BaseModel):
    status: str
    notes: str | None = None
    applied_date: str | None = None


class AssistantChatPayload(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    job_id: str = ""


class GeminiKeyPayload(BaseModel):
    gemini_api_key: str = Field(min_length=10, max_length=256)


# ---------- Health ----------
@app.get("/api/health")
def health() -> dict[str, Any]:
    settings, _ = _ctx()
    has_ai = bool(settings.gemini_api_key and settings.gemini_api_key != "your_gemini_api_key_here")
    return {
        "status": "ok",
        "app": "Meridian",
        "ai_configured": has_ai,
        "ai_model": settings.gemini_model,
        "sources": list(ALLOWED_SOURCES),
        "auth_mode": "local_jwt",
    }


# ---------- Auth ----------
@app.post("/api/auth/signup")
def signup(payload: SignupPayload) -> dict[str, Any]:
    settings, db = _ctx()
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if db.get_user_by_email(email):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = db.create_user(email=email, password_hash=hash_password(payload.password), full_name=payload.full_name)
    token = create_session_token(user["id"], user["email"], settings.app_secret, settings.session_ttl_hours)
    public = db.public_user(user["id"])
    return {"token": token, "user": public}


@app.post("/api/auth/login")
def login(payload: LoginPayload) -> dict[str, Any]:
    settings, db = _ctx()
    user = db.get_user_by_email(payload.email)
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token = create_session_token(user["id"], user["email"], settings.app_secret, settings.session_ttl_hours)
    return {"token": token, "user": db.public_user(user["id"])}


@app.post("/api/auth/forgot-password")
def forgot_password(payload: ForgotPasswordPayload) -> dict[str, Any]:
    _, db = _ctx()
    user = db.get_user_by_email(payload.email)
    if not user:
        return {"ok": True, "message": "If an account exists for that email, a reset link has been generated."}
    reset_tok = db.create_password_reset(user["id"], int(time.time()) + 1800)
    return {
        "ok": True,
        "message": "Local mode: no SMTP email server is configured, so use the reset token below (valid for 30 minutes).",
        "reset_token": reset_tok,
    }


@app.post("/api/auth/reset-password")
def reset_password(payload: ResetPasswordPayload) -> dict[str, Any]:
    _, db = _ctx()
    uid = db.consume_password_reset(payload.token.strip(), int(time.time()))
    if not uid:
        raise HTTPException(status_code=400, detail="Reset token is invalid or expired.")
    db.update_password(uid, hash_password(payload.new_password))
    return {"ok": True, "message": "Password updated. You can now log in."}


@app.get("/api/auth/me")
def me(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    prefs = db.get_preferences(user["id"])
    resume = db.get_resume(user["id"])
    return {
        "user": user,
        "completion": compute_profile_completion(user, prefs, bool(resume)),
        "has_resume": bool(resume),
    }


@app.post("/api/auth/change-password")
def change_password(payload: ChangePasswordPayload, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    full_user = db.get_user(user["id"])
    if not full_user or not verify_password(payload.current_password, full_user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    db.update_password(user["id"], hash_password(payload.new_password))
    return {"ok": True, "message": "Password changed successfully."}


@app.delete("/api/auth/account")
def delete_account(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    settings, db = _ctx()
    user_upload_dir = settings.uploads_dir / user["id"]
    if user_upload_dir.exists():
        shutil.rmtree(user_upload_dir, ignore_errors=True)
    db.delete_user(user["id"])
    return {"ok": True, "message": "Account and all associated data deleted."}


# ---------- Profile & Preferences ----------
@app.get("/api/profile")
def get_profile(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    prefs = db.get_preferences(user["id"])
    resume = db.get_resume(user["id"])
    return {
        "user": user,
        "preferences": prefs,
        "resume": resume,
        "completion": compute_profile_completion(user, prefs, bool(resume)),
    }


@app.put("/api/profile")
def update_profile(payload: ProfileUpdatePayload, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    updated_user = db.update_user(user["id"], payload.user) if payload.user else user
    updated_prefs = db.save_preferences(user["id"], payload.preferences) if payload.preferences else db.get_preferences(user["id"])
    resume = db.get_resume(user["id"])
    return {
        "user": updated_user,
        "preferences": updated_prefs,
        "resume": resume,
        "completion": compute_profile_completion(updated_user or user, updated_prefs, bool(resume)),
    }


# ---------- Resume & AI Analysis ----------
@app.get("/api/resume")
def get_resume(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    return {"resume": db.get_resume(user["id"])}


@app.post("/api/resume/upload")
async def upload_resume(file: UploadFile = File(...), user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    settings, db = _ctx()
    filename = file.filename or ""
    suffix = Path(filename).suffix.lower()
    if suffix not in {".pdf", ".docx", ".doc", ".txt"}:
        raise HTTPException(status_code=400, detail="Unsupported file format. Upload a PDF or DOCX resume.")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File size exceeds the 10 MB limit.")

    user_dir = settings.uploads_dir / user["id"]
    user_dir.mkdir(parents=True, exist_ok=True)
    # Remove any prior resume file
    for old in user_dir.iterdir():
        if old.is_file():
            old.unlink(missing_ok=True)

    target = user_dir / f"resume{suffix}"
    target.write_bytes(data)

    try:
        extracted = extract_resume_text(target)
    except Exception as exc:
        target.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    analysis = analyze_resume_with_ai(_user_gemini_key(settings, db, user["id"]), settings.gemini_model, extracted)
    summary = str(analysis.get("ai_summary") or "")
    status = "completed" if analysis.get("source") == "ai" else "completed_local"
    mime = "application/pdf" if suffix == ".pdf" else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    saved = db.save_resume(
        user["id"],
        original_filename=filename,
        stored_path=str(target),
        mime_type=mime,
        file_size=len(data),
        extracted_text=extracted,
        analysis=analysis,
        ai_summary=summary,
        analysis_status=status,
    )
    saved.pop("extracted_text", None)
    db.add_notification(
        user["id"],
        kind="resume",
        title="Resume analyzed",
        message=f"'{filename}' was uploaded and analyzed. Review extracted skills & suggested roles.",
        dedup_key=f"resume:{saved['uploaded_at']}",
    )
    return {"resume": saved}


@app.get("/api/resume/file")
def preview_resume_file(user: dict[str, Any] = Depends(_current_user)) -> FileResponse:
    _, db = _ctx()
    res = db.get_resume(user["id"])
    if not res or not res.get("stored_path"):
        raise HTTPException(status_code=404, detail="No resume uploaded yet.")
    path = Path(res["stored_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Resume file missing on disk.")
    return FileResponse(
        str(path),
        media_type=res.get("mime_type") or "application/pdf",
        headers={"Content-Disposition": f'inline; filename="{res.get("original_filename") or path.name}"'},
    )


@app.put("/api/resume/analysis")
def save_resume_analysis(payload: ResumeAnalysisPayload, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    existing = db.get_resume(user["id"])
    if not existing:
        raise HTTPException(status_code=404, detail="Upload a resume first.")
    updated = db.update_resume_analysis(
        user["id"],
        analysis=payload.analysis,
        ai_summary=payload.ai_summary or existing.get("ai_summary", ""),
        status="reviewed",
    )
    if updated:
        updated.pop("extracted_text", None)
    return {"resume": updated}


@app.post("/api/resume/reanalyze")
def reanalyze_resume(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    settings, db = _ctx()
    existing = db.get_resume(user["id"], include_text=True)
    if not existing or not existing.get("extracted_text"):
        raise HTTPException(status_code=400, detail="Upload a resume first.")
    analysis = analyze_resume_with_ai(_user_gemini_key(settings, db, user["id"]), settings.gemini_model, existing["extracted_text"])
    status = "completed" if analysis.get("source") == "ai" else "completed_local"
    updated = db.update_resume_analysis(user["id"], analysis, str(analysis.get("ai_summary") or ""), status)
    if updated:
        updated.pop("extracted_text", None)
    return {"resume": updated}


@app.post("/api/resume/apply-to-profile")
def apply_resume_to_profile(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    res = db.get_resume(user["id"])
    if not res:
        raise HTTPException(status_code=400, detail="Upload and analyze a resume first.")
    a = res.get("analysis") or {}
    prefs = db.get_preferences(user["id"])

    user_updates: dict[str, Any] = {}
    if a.get("full_name") and not user.get("full_name"):
        user_updates["full_name"] = a["full_name"]
    if a.get("phone") and not user.get("phone"):
        user_updates["phone"] = a["phone"]
    if a.get("location") and not user.get("city"):
        user_updates["city"] = a["location"].split(",")[0].strip()

    def _merge(existing_list: list[str], incoming: list[str]) -> list[str]:
        seen = {x.lower() for x in existing_list}
        out = list(existing_list)
        for item in incoming or []:
            if item and item.strip().lower() not in seen:
                out.append(item.strip())
                seen.add(item.strip().lower())
        return out

    pref_updates = {
        "preferred_job_titles": _merge(prefs.get("preferred_job_titles", []), a.get("potential_job_roles", [])[:5]),
        "technical_skills": _merge(prefs.get("technical_skills", []), a.get("technical_skills", [])),
        "programming_languages": _merge(prefs.get("programming_languages", []), a.get("programming_languages", [])),
        "frameworks": _merge(prefs.get("frameworks", []), a.get("frameworks", [])),
        "tools": _merge(prefs.get("tools", []), a.get("tools", [])),
        "soft_skills": _merge(prefs.get("soft_skills", []), a.get("soft_skills", [])),
        "certifications": _merge(prefs.get("certifications", []), a.get("certifications", [])),
    }
    if a.get("experience_level") in {"fresher", "internship", "lt_1", "1_3", "3_5", "5_plus"}:
        pref_updates["experience_level"] = a["experience_level"]

    new_user = db.update_user(user["id"], user_updates) if user_updates else user
    new_prefs = db.save_preferences(user["id"], pref_updates)
    return {
        "user": new_user,
        "preferences": new_prefs,
        "completion": compute_profile_completion(new_user or user, new_prefs, True),
    }


@app.delete("/api/resume")
def delete_resume(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    path = db.delete_resume(user["id"])
    if path and Path(path).exists():
        Path(path).unlink(missing_ok=True)
    return {"ok": True}


# ---------- Live Job Discovery Engine ----------
def _append_event(events: list[dict[str, Any]], stage: str, status: str = "active") -> None:
    for ev in events:
        if ev["status"] == "active":
            ev["status"] = "done"
    events.append({"stage": stage, "status": status, "ts": utc_now_iso()})


def _run_discovery_worker(user_id: str, search_id: str) -> None:
    settings, db = _ctx()
    events: list[dict[str, Any]] = [{"stage": "Understanding your profile...", "status": "done", "ts": utc_now_iso()}]
    try:
        user = db.get_user(user_id)
        if not user:
            return
        prefs = db.get_preferences(user_id)
        resume = db.get_resume(user_id, include_text=True)
        resume_text = (resume or {}).get("extracted_text", "")
        resume_analysis = (resume or {}).get("analysis", {})
        skills = db.get_all_skills(user_id)
        profile_version = int(user.get("profile_version", 1))

        _append_event(events, "Analysing your resume...")
        db.update_search(search_id, stage="Analysing your resume...", events_json=json.dumps(events))

        user_ai_key = _user_gemini_key(settings, db, user_id)
        queries = generate_search_queries(user_ai_key, settings.gemini_model, user, prefs, resume_analysis)
        primary_loc = (
            (prefs.get("preferred_cities") or [None])[0]
            or user.get("city")
            or ("India" if prefs.get("anywhere_in_india") else "India")
        )
        remote_only = prefs.get("work_arrangements") == ["remote"]
        conn_query = ConnectorQuery(
            keywords=queries,
            location=primary_loc,
            country=user.get("country") or "India",
            employment_types=prefs.get("employment_types", []),
            remote_only=remote_only,
            posting_age_days=int(prefs.get("job_posting_age_days") or 7),
            results_per_keyword=12,
        )

        def on_stage(stage_label: str, _source: str) -> None:
            _append_event(events, stage_label)
            db.update_search(search_id, stage=stage_label, events_json=json.dumps(events))

        raw_jobs, source_statuses = run_all_connectors(
            settings,
            prefs.get("enabled_sources", list(ALLOWED_SOURCES)),
            conn_query,
            on_stage=on_stage,
        )

        _append_event(events, "Removing duplicate listings...")
        db.update_search(
            search_id,
            stage="Removing duplicate listings...",
            events_json=json.dumps(events),
            source_statuses_json=json.dumps(source_statuses),
            total_found=len(raw_jobs),
        )

        unique_jobs = deduplicate_jobs(raw_jobs)
        persisted_ids: list[str] = []
        new_count = 0
        for item in unique_jobs:
            jid, is_new = db.upsert_consolidated_job(item)
            persisted_ids.append(jid)
            if is_new:
                new_count += 1

        _append_event(events, "Calculating AI match scores...")
        db.update_search(
            search_id,
            stage="Calculating AI match scores...",
            events_json=json.dumps(events),
            unique_count=len(unique_jobs),
            new_count=new_count,
        )

        strong_count = 0
        # Score up to 24 jobs per search using AI cache to avoid redundant LLM calls
        for idx, jid in enumerate(persisted_ids[:24]):
            job_row = db.get_job_for_user(user_id, jid)
            if not job_row:
                continue
            d_hash = job_row.get("description_hash") or db.desc_hash(job_row.get("description", ""))
            cached = db.get_cached_match(user_id, jid, profile_version, d_hash)
            if cached:
                if cached["match_score"] >= 75:
                    strong_count += 1
                continue

            match = match_job_with_ai(
                user_ai_key,
                settings.gemini_model,
                user,
                prefs,
                resume_text,
                skills,
                job_row,
            )
            db.save_job_match(
                user_id,
                jid,
                profile_version=profile_version,
                desc_hash=d_hash,
                match_score=match["match_score"],
                recommendation=match["recommendation"],
                match_source=match["match_source"],
                why_matches=match["why_matches"],
                matched_skills=match["matched_skills"],
                missing_skills=match["missing_skills"],
                concerns=match["concerns"],
                breakdown=match["breakdown"],
                search_id=search_id,
            )
            if match["match_score"] >= 75:
                strong_count += 1
                db.add_notification(
                    user_id,
                    kind="strong_match",
                    title=f"Strong Match ({match['match_score']}%)",
                    message=f"{job_row['title']} at {job_row['company']} looks like an excellent fit.",
                    dedup_key=f"strong:{jid}",
                )

        # Ensure any remaining jobs beyond 24 still receive a grounded local match score
        if len(persisted_ids) > 24:
            from backend.ai_service import heuristic_match_job

            for jid in persisted_ids[24:]:
                job_row = db.get_job_for_user(user_id, jid)
                if not job_row:
                    continue
                d_hash = job_row.get("description_hash") or db.desc_hash(job_row.get("description", ""))
                if db.get_cached_match(user_id, jid, profile_version, d_hash):
                    continue
                h = heuristic_match_job(user, prefs, skills, job_row)
                db.save_job_match(
                    user_id,
                    jid,
                    profile_version=profile_version,
                    desc_hash=d_hash,
                    match_score=h["match_score"],
                    recommendation=h["recommendation"],
                    match_source=h["match_source"],
                    why_matches=h["why_matches"],
                    matched_skills=h["matched_skills"],
                    missing_skills=h["missing_skills"],
                    concerns=h["concerns"],
                    breakdown=h["breakdown"],
                    search_id=search_id,
                )

        _append_event(events, "Preparing your recommendations...", status="done")
        db.update_search(
            search_id,
            status="completed",
            stage="Search completed",
            events_json=json.dumps(events),
            source_statuses_json=json.dumps(source_statuses),
            total_found=len(raw_jobs),
            unique_count=len(unique_jobs),
            new_count=new_count,
            strong_count=strong_count,
            finished_at=utc_now_iso(),
        )
        db.add_notification(
            user_id,
            kind="search",
            title="Job search completed",
            message=f"Found {len(unique_jobs)} unique jobs ({new_count} new, {strong_count} strong matches).",
            dedup_key=f"search:{search_id}",
        )
    except Exception as exc:
        logger.exception("Discovery search %s failed", search_id)
        _append_event(events, f"Search failed: {exc}", status="error")
        db.update_search(
            search_id,
            status="failed",
            stage="Search failed",
            events_json=json.dumps(events),
            error=str(exc),
            finished_at=utc_now_iso(),
        )
    finally:
        with _search_lock:
            _active_searches.pop(user_id, None)


@app.post("/api/discovery/start")
def start_discovery(user: dict[str, Any] = Depends(_current_user)) -> JSONResponse:
    _, db = _ctx()
    with _search_lock:
        existing_sid = _active_searches.get(user["id"])
        if existing_sid:
            return JSONResponse(
                {"already_running": True, "search": db.get_search(user["id"], existing_sid)},
                status_code=200,
            )

        prefs = db.get_preferences(user["id"])
        resume = db.get_resume(user["id"])
        if not prefs.get("preferred_job_titles") and not (resume and resume.get("analysis", {}).get("potential_job_roles")):
            raise HTTPException(
                status_code=400,
                detail="Add at least one preferred job title or upload a resume before searching.",
            )

        sid = db.create_search(user["id"], {"titles": prefs.get("preferred_job_titles"), "cities": prefs.get("preferred_cities"), "sources": prefs.get("enabled_sources")})
        _active_searches[user["id"]] = sid

    t = threading.Thread(target=_run_discovery_worker, args=(user["id"], sid), daemon=True)
    t.start()
    return JSONResponse({"already_running": False, "search": db.get_search(user["id"], sid)}, status_code=202)


@app.get("/api/discovery/status")
def discovery_status(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    with _search_lock:
        running = user["id"] in _active_searches
    return {
        "running": running,
        "latest": db.get_latest_search(user["id"]),
        "history": db.list_searches(user["id"], limit=8),
    }


@app.get("/api/discovery/sources")
def discovery_sources(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    settings, db = _ctx()
    latest = db.get_latest_search(user["id"])
    statuses = (latest or {}).get("source_statuses", {})
    return {
        "sources": [
            {
                "id": "naukri",
                "name": "Naukri",
                "authorized_key_set": bool(settings.naukri_api_key),
                "last_status": statuses.get("naukri", {"status": "ready", "count": 0}),
            },
            {
                "id": "linkedin",
                "name": "LinkedIn",
                "authorized_key_set": bool(settings.linkedin_rapidapi_key),
                "last_status": statuses.get("linkedin", {"status": "ready", "count": 0}),
            },
            {
                "id": "indeed",
                "name": "Indeed",
                "authorized_key_set": bool(settings.indeed_publisher_id),
                "last_status": statuses.get("indeed", {"status": "ready", "count": 0}),
            },
        ]
    }


# ---------- Dashboard ----------
@app.get("/api/dashboard")
def get_dashboard(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    prefs = db.get_preferences(user["id"])
    resume = db.get_resume(user["id"])
    completion = compute_profile_completion(user, prefs, bool(resume))
    all_jobs = db.list_jobs_for_user(user["id"], limit=200)
    saved_jobs = db.list_jobs_for_user(user["id"], saved_only=True, limit=100)
    latest_search = db.get_latest_search(user["id"])

    today_prefix = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    discovered_today = [j for j in all_jobs if (j.get("discovered_at") or "").startswith(today_prefix)]
    highly_relevant = [j for j in all_jobs if j.get("match_score", 0) >= 75]
    new_opps = [j for j in discovered_today if not j.get("tracking_status") and not j.get("is_saved")]

    company_counts = Counter(j["company"] for j in highly_relevant if j.get("company"))
    recommended_companies = [{"name": name, "count": cnt} for name, cnt in company_counts.most_common(6)]

    pref_titles = [t.lower() for t in prefs.get("preferred_job_titles", [])]
    matching_preferred = [
        j for j in all_jobs if any(tok in (j.get("title") or "").lower() for t in pref_titles for tok in t.split() if len(tok) >= 3)
    ][:4]

    suggestions: list[str] = []
    if not resume:
        suggestions.append("Upload your PDF or DOCX resume to unlock AI role extraction and accurate match explanations.")
    if not prefs.get("preferred_job_titles"):
        suggestions.append("Add 2–4 preferred job titles so searches stay laser-focused.")
    if not prefs.get("salary_min"):
        suggestions.append("Set your expected salary range to improve compensation fit scoring.")
    if len(db.get_all_skills(user["id"])) < 5:
        suggestions.append("Add at least 5 technical skills to sharpen skill-gap analysis.")

    return {
        "user": user,
        "completion": completion,
        "resume_status": {
            "uploaded": bool(resume),
            "filename": (resume or {}).get("original_filename", ""),
            "analysis_status": (resume or {}).get("analysis_status", "none"),
            "uploaded_at": (resume or {}).get("uploaded_at", ""),
        },
        "last_search": latest_search,
        "metrics": {
            "discovered_today": len(discovered_today),
            "highly_relevant": len(highly_relevant),
            "saved_count": len(saved_jobs),
            "new_opportunities": len(new_opps),
            "total_discovered": len(all_jobs),
        },
        "top_recommendations": all_jobs[:4],
        "recently_discovered": sorted(all_jobs, key=lambda j: j.get("discovered_at", ""), reverse=True)[:4],
        "matching_preferred_roles": matching_preferred,
        "recommended_companies": recommended_companies,
        "profile_suggestions": suggestions,
    }


# ---------- Jobs (Filters, Sorting, Pagination) ----------
def _is_within_days(posted_str: str, max_days: int) -> bool:
    if not posted_str:
        return False
    try:
        dt = datetime.fromisoformat(posted_str[:10]).replace(tzinfo=timezone.utc)
        return dt >= datetime.now(timezone.utc) - timedelta(days=max_days)
    except ValueError:
        return False


@app.get("/api/jobs")
def list_jobs(
    q: str = Query(""),
    location: str = Query(""),
    work_mode: str = Query("all"),
    employment_type: str = Query("all"),
    salary_min: int | None = Query(default=None),
    experience: str = Query("all"),
    skill: str = Query(""),
    company: str = Query(""),
    source: str = Query("all"),
    posting_age_days: int = Query(0, ge=0, le=90),
    min_score: int = Query(0, ge=0, le=100),
    sort: str = Query("best_match"),
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=50),
    user: dict[str, Any] = Depends(_current_user),
) -> dict[str, Any]:
    _, db = _ctx()
    items = db.list_jobs_for_user(user["id"], limit=500)

    def _matches(j: dict[str, Any]) -> bool:
        if min_score and j.get("match_score", 0) < min_score:
            return False
        if q.strip():
            blob = f"{j.get('title','')} {j.get('company','')} {j.get('description','')}".lower()
            if q.strip().lower() not in blob:
                return False
        if location.strip() and location.strip().lower() not in (j.get("location") or "").lower():
            return False
        if work_mode != "all" and j.get("work_mode") != work_mode:
            return False
        if employment_type != "all" and j.get("employment_type") != employment_type:
            return False
        if salary_min is not None:
            s_max = j.get("salary_max") or j.get("salary_min")
            if s_max is None or float(s_max) < salary_min:
                return False
        if experience != "all":
            blob = f"{j.get('title','')} {j.get('experience_text','')}".lower()
            if experience == "fresher" and not any(k in blob for k in ("fresher", "intern", "junior", "0-", "0 ", "entry")):
                return False
            if experience == "1_3" and not any(k in blob for k in ("1", "2", "3")):
                return False
        if skill.strip():
            s_low = skill.strip().lower()
            skills_blob = " ".join(j.get("matched_skills", []) + j.get("missing_skills", [])).lower()
            if s_low not in skills_blob and s_low not in (j.get("description") or "").lower():
                return False
        if company.strip() and company.strip().lower() not in (j.get("company") or "").lower():
            return False
        if source != "all":
            platforms = {s.get("platform") for s in j.get("sources", [])}
            if source not in platforms and j.get("primary_source") != source:
                return False
        if posting_age_days > 0 and not _is_within_days(j.get("posted_at") or "", posting_age_days):
            return False
        return True

    filtered = [j for j in items if _matches(j)]

    if sort == "newest":
        filtered.sort(key=lambda j: (j.get("posted_at") or "", j.get("discovered_at") or ""), reverse=True)
    elif sort == "highest_salary":
        filtered.sort(key=lambda j: float(j.get("salary_max") or j.get("salary_min") or 0), reverse=True)
    elif sort == "most_relevant":
        filtered.sort(
            key=lambda j: (j.get("match_score", 0) * 0.7 + (20 if j.get("posted_at") else 0) + (10 if j.get("salary_text") else 0)),
            reverse=True,
        )
    else:
        filtered.sort(key=lambda j: (j.get("match_score", 0), j.get("discovered_at") or ""), reverse=True)

    total = len(filtered)
    start = (page - 1) * page_size
    page_items = filtered[start : start + page_size]

    return {
        "jobs": page_items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    job = db.get_job_for_user(user["id"], job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    if job.get("is_saved") and not job.get("is_viewed"):
        db.update_saved_job(user["id"], job_id, viewed=True)
        job["is_viewed"] = True
    return {"job": job}


@app.post("/api/jobs/{job_id}/rematch")
def rematch_job(job_id: str, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    settings, db = _ctx()
    job = db.get_job_for_user(user["id"], job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    prefs = db.get_preferences(user["id"])
    resume = db.get_resume(user["id"], include_text=True)
    skills = db.get_all_skills(user["id"])
    match = match_job_with_ai(
        _user_gemini_key(settings, db, user["id"]),
        settings.gemini_model,
        user,
        prefs,
        (resume or {}).get("extracted_text", ""),
        skills,
        job,
    )
    d_hash = job.get("description_hash") or db.desc_hash(job.get("description", ""))
    db.save_job_match(
        user["id"],
        job_id,
        profile_version=int(user.get("profile_version", 1)),
        desc_hash=d_hash,
        match_score=match["match_score"],
        recommendation=match["recommendation"],
        match_source=match["match_source"],
        why_matches=match["why_matches"],
        matched_skills=match["matched_skills"],
        missing_skills=match["missing_skills"],
        concerns=match["concerns"],
        breakdown=match["breakdown"],
    )
    return {"job": db.get_job_for_user(user["id"], job_id)}


# ---------- Saved Jobs ----------
@app.get("/api/saved")
def list_saved(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    return {"jobs": db.list_jobs_for_user(user["id"], saved_only=True, limit=200)}


@app.post("/api/saved/{job_id}")
def save_job(job_id: str, payload: SaveJobPayload = SaveJobPayload(), user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    if not db.get_job_for_user(user["id"], job_id):
        raise HTTPException(status_code=404, detail="Job not found.")
    db.save_job(user["id"], job_id, notes=payload.notes)
    return {"job": db.get_job_for_user(user["id"], job_id)}


@app.patch("/api/saved/{job_id}")
def update_saved(job_id: str, payload: UpdateSavedPayload, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    db.update_saved_job(
        user["id"],
        job_id,
        notes=payload.notes,
        viewed=payload.viewed,
        applied_externally=payload.applied_externally,
    )
    if payload.applied_externally is True:
        db.upsert_tracking(user["id"], job_id, status="applied")
    return {"job": db.get_job_for_user(user["id"], job_id)}


@app.delete("/api/saved/{job_id}")
def unsave_job(job_id: str, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    db.unsave_job(user["id"], job_id)
    return {"ok": True}


# ---------- Job Tracker ----------
@app.get("/api/tracker")
def list_tracked(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    jobs = db.list_jobs_for_user(user["id"], tracked_only=True, limit=250)
    counts = {st: 0 for st in TRACKING_STATUSES}
    for j in jobs:
        st = j.get("tracking_status")
        if st in counts:
            counts[st] += 1
    return {"jobs": jobs, "counts": counts}


@app.put("/api/tracker/{job_id}")
def set_tracking(job_id: str, payload: TrackingPayload, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    if payload.status not in TRACKING_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Choose one of {TRACKING_STATUSES}.")
    _, db = _ctx()
    if not db.get_job_for_user(user["id"], job_id):
        raise HTTPException(status_code=404, detail="Job not found.")
    db.upsert_tracking(user["id"], job_id, payload.status, notes=payload.notes, applied_date=payload.applied_date)
    return {"job": db.get_job_for_user(user["id"], job_id)}


@app.delete("/api/tracker/{job_id}")
def remove_tracking(job_id: str, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    db.delete_tracking(user["id"], job_id)
    return {"ok": True}


# ---------- AI Career Assistant ----------
@app.get("/api/assistant/messages")
def assistant_history(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    return {"messages": db.list_assistant_messages(user["id"])}


@app.post("/api/assistant/chat")
def assistant_chat(payload: AssistantChatPayload, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    settings, db = _ctx()
    prefs = db.get_preferences(user["id"])
    resume = db.get_resume(user["id"], include_text=True)
    history = db.list_assistant_messages(user["id"], limit=20)
    job_ctx = db.get_job_for_user(user["id"], payload.job_id) if payload.job_id else None

    user_msg = db.add_assistant_message(user["id"], "user", payload.message.strip(), payload.job_id)
    reply_text = chat_with_assistant(
        _user_gemini_key(settings, db, user["id"]),
        settings.gemini_model,
        user=user,
        prefs=prefs,
        resume_text=(resume or {}).get("extracted_text", ""),
        resume_analysis=(resume or {}).get("analysis", {}),
        history=history,
        question=payload.message.strip(),
        job_context=job_ctx,
    )
    bot_msg = db.add_assistant_message(user["id"], "assistant", reply_text, payload.job_id)
    return {"user_message": user_msg, "assistant_message": bot_msg}


@app.delete("/api/assistant/messages")
def assistant_clear(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    db.clear_assistant_messages(user["id"])
    return {"ok": True}


# ---------- Notifications & Settings ----------
@app.get("/api/notifications")
def list_notifications(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    items = db.list_notifications(user["id"])
    unread = sum(1 for n in items if not n["is_read"])
    return {"notifications": items, "unread_count": unread}


@app.post("/api/notifications/read")
def read_notifications(notif_id: str | None = Query(default=None), user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    db.mark_notifications_read(user["id"], notif_id)
    return {"ok": True}


@app.get("/api/settings/status")
def settings_status(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    settings, db = _ctx()
    prefs = db.get_preferences(user["id"])
    raw_key = _user_gemini_key(settings, db, user["id"])
    has_own_key = bool(db.get_user_gemini_key_enc(user["id"]))
    return {
        "ai_configured": bool(raw_key),
        "has_own_key": has_own_key,
        "ai_key_hint": mask_api_key(raw_key) if has_own_key else "",
        "byok_required": not settings.allow_global_gemini_key,
        "ai_model": settings.gemini_model,
        "match_weights": prefs.get("match_weights", DEFAULT_MATCH_WEIGHTS),
        "naukri_authorized_key": bool(settings.naukri_api_key),
        "linkedin_authorized_key": bool(settings.linkedin_rapidapi_key),
        "indeed_authorized_key": bool(settings.indeed_publisher_id),
    }


@app.post("/api/settings/gemini-key")
def save_gemini_key(payload: GeminiKeyPayload, user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    settings, db = _ctx()
    key = payload.gemini_api_key.strip()
    if len(key) < 20 or " " in key:
        raise HTTPException(
            status_code=400,
            detail="That doesn't look like a valid Gemini API key. Copy the full key from Google AI Studio (aistudio.google.com/apikey).",
        )
    encrypted = encrypt_secret(key, settings.app_secret)
    db.set_user_gemini_key(user["id"], encrypted)
    return {
        "ok": True,
        "ai_configured": True,
        "has_own_key": True,
        "ai_key_hint": mask_api_key(key),
    }


@app.delete("/api/settings/gemini-key")
def remove_gemini_key(user: dict[str, Any] = Depends(_current_user)) -> dict[str, Any]:
    _, db = _ctx()
    db.set_user_gemini_key(user["id"], "")
    return {"ok": True, "ai_configured": False, "has_own_key": False, "ai_key_hint": ""}


# ---------- Production SPA Serving ----------
_boot = load_settings()
if _boot.frontend_dist.exists():
    assets_dir = _boot.frontend_dist / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = _boot.frontend_dist / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_boot.frontend_dist / "index.html"))
