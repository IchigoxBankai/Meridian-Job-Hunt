"""Comprehensive backend tests covering Meridian's full user journey."""

from pathlib import Path

from fastapi.testclient import TestClient

from backend.ai_service import weighted_score
from backend.config import Settings
from backend.connectors import NormalizedJob, deduplicate_jobs
from backend.db import MeridianDB
from backend.main import app


def _setup_client(tmp_path: Path, monkeypatch) -> tuple[TestClient, MeridianDB]:
    import backend.main as main_mod

    s = Settings(
        root=tmp_path,
        gemini_api_key="",  # Force deterministic local fallbacks during tests
        gemini_model="gemini-3.5-flash-lite",
        app_secret="test-secret-meridian-key",
        app_host="127.0.0.1",
        app_port=8765,
        session_ttl_hours=24,
        db_path=tmp_path / "meridian_test.db",
        uploads_dir=tmp_path / "uploads",
        frontend_dist=tmp_path / "dist",
    )
    s.uploads_dir.mkdir(parents=True, exist_ok=True)
    db = MeridianDB(s.db_path)
    monkeypatch.setattr(main_mod, "_ctx", lambda: (s, db))
    return TestClient(app), db


def test_full_auth_onboarding_resume_save_track_journey(tmp_path: Path, monkeypatch) -> None:
    client, db = _setup_client(tmp_path, monkeypatch)

    # Protected routes reject unauthenticated access
    assert client.get("/api/profile").status_code == 401
    assert client.get("/api/dashboard").status_code == 401

    # 1. Signup
    su = client.post(
        "/api/auth/signup",
        json={"full_name": "Test Candidate", "email": "candidate@example.com", "password": "password123"},
    )
    assert su.status_code == 200
    token = su.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Onboarding / Profile update
    upd = client.put(
        "/api/profile",
        headers=headers,
        json={
            "user": {"city": "Mumbai", "country": "India", "highest_qualification": "B.Sc. IT", "onboarding_completed": True, "onboarding_step": 4},
            "preferences": {
                "preferred_job_titles": ["Frontend Developer", "React Developer"],
                "preferred_cities": ["Mumbai"],
                "employment_types": ["fulltime", "internship"],
                "work_arrangements": ["remote", "hybrid"],
                "salary_min": 400000,
                "salary_max": 800000,
                "salary_currency": "INR",
                "technical_skills": ["React.js", "TypeScript"],
            },
        },
    )
    assert upd.status_code == 200
    assert upd.json()["user"]["onboarding_completed"] is True
    assert upd.json()["preferences"]["salary_currency"] == "INR"

    # 3. Upload & analyze resume (.txt fixture)
    up = client.post(
        "/api/resume/upload",
        headers=headers,
        files={"file": ("resume.txt", b"Test Candidate\nMumbai\nReact.js TypeScript JavaScript Firebase Node.js REST API\nB.Sc IT 2026", "text/plain")},
    )
    assert up.status_code == 200
    resume = up.json()["resume"]
    assert resume["original_filename"] == "resume.txt"
    assert "Frontend Developer" in resume["analysis"]["potential_job_roles"]

    # Apply extracted details to profile
    ap = client.post("/api/resume/apply-to-profile", headers=headers)
    assert ap.status_code == 200
    assert "React.js" in ap.json()["preferences"]["technical_skills"]

    # 4. Seed consolidated job & match via DB (no fake live search claim)
    uid = su.json()["user"]["id"]
    jid, is_new = db.upsert_consolidated_job(
        NormalizedJob(
            title="React Frontend Developer",
            company="Acme Software Pvt Ltd",
            location="Mumbai, India",
            primary_source="naukri",
            original_url="https://www.naukri.com/react-1",
            work_mode="hybrid",
            employment_type="fulltime",
            salary_text="₹6.0L – ₹9.0L",
            salary_min=600000,
            salary_max=900000,
            description="Looking for React.js and TypeScript frontend developer.",
            posted_at="2026-12-28",
        ).to_dict()
    )
    assert is_new is True
    db.save_job_match(
        uid,
        jid,
        profile_version=ap.json()["user"]["profile_version"],
        desc_hash=db.desc_hash("Looking for React.js and TypeScript frontend developer."),
        match_score=84,
        recommendation="Excellent Match",
        match_source="ai",
        why_matches="Strong React and TypeScript overlap.",
        matched_skills=["React.js", "TypeScript"],
        missing_skills=["Redux"],
        concerns=["Hybrid Mumbai office"],
        breakdown={"skills": 90, "experience": 85, "title": 90, "education": 80, "location": 95, "employment_type": 90, "salary": 80, "work_arrangement": 85},
    )

    # 5. Discover Jobs filter & sort
    jobs_res = client.get("/api/jobs?source=naukri&min_score=80&sort=best_match", headers=headers)
    assert jobs_res.status_code == 200
    assert jobs_res.json()["total"] == 1
    assert jobs_res.json()["jobs"][0]["match_score"] == 84

    # 6. Save job & mark applied externally -> syncs to tracker
    assert client.post(f"/api/saved/{jid}", headers=headers, json={"notes": "Great fit"}).status_code == 200
    assert client.patch(f"/api/saved/{jid}", headers=headers, json={"applied_externally": True}).status_code == 200

    tracker = client.get("/api/tracker", headers=headers)
    assert tracker.status_code == 200
    assert tracker.json()["counts"]["applied"] == 1

    # 7. Dashboard reflects metrics
    dash = client.get("/api/dashboard", headers=headers)
    assert dash.status_code == 200
    assert dash.json()["metrics"]["saved_count"] == 1
    assert dash.json()["metrics"]["highly_relevant"] == 1

    # 8. Account deletion cleans up user data & files
    assert client.delete("/api/auth/account", headers=headers).status_code == 200
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_duplicate_consolidation_retains_verified_links() -> None:
    j1 = NormalizedJob(
        title="Junior Frontend Developer",
        company="Orbit Labs Pvt Ltd",
        location="Mumbai",
        primary_source="naukri",
        original_url="https://www.naukri.com/job/101",
        description="Build responsive React web apps using TypeScript, REST APIs, and Tailwind CSS.",
    )
    j2 = NormalizedJob(
        title="Junior Frontend Developer",
        company="Orbit Labs",
        location="Mumbai, Maharashtra",
        primary_source="linkedin",
        original_url="https://www.linkedin.com/jobs/view/202",
        description="Build responsive React web apps using TypeScript, REST APIs, and Tailwind CSS.",
    )
    j_diff_city = NormalizedJob(
        title="Junior Frontend Developer",
        company="Orbit Labs",
        location="Bengaluru",
        primary_source="indeed",
        original_url="https://in.indeed.com/viewjob?jk=303",
        description="Build responsive React web apps using TypeScript, REST APIs, and Tailwind CSS.",
    )
    consolidated = deduplicate_jobs([j1, j2, j_diff_city])
    assert len(consolidated) == 2
    mumbai = next(c for c in consolidated if "mumbai" in c["location"].lower())
    platforms = {s["platform"] for s in mumbai["sources"]}
    assert platforms == {"naukri", "linkedin"}


def test_password_reset_flow(tmp_path: Path, monkeypatch) -> None:
    client, _ = _setup_client(tmp_path, monkeypatch)
    client.post("/api/auth/signup", json={"full_name": "Reset User", "email": "reset@example.com", "password": "oldpassword"})
    fp = client.post("/api/auth/forgot-password", json={"email": "reset@example.com"})
    assert fp.status_code == 200
    reset_tok = fp.json()["reset_token"]
    rp = client.post("/api/auth/reset-password", json={"token": reset_tok, "new_password": "newpassword123"})
    assert rp.status_code == 200
    assert client.post("/api/auth/login", json={"email": "reset@example.com", "password": "oldpassword"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "reset@example.com", "password": "newpassword123"}).status_code == 200


def test_weighted_match_scoring_is_consistent() -> None:
    bd = {"skills": 90, "experience": 80, "title": 100, "education": 70, "location": 90, "employment_type": 100, "salary": 60, "work_arrangement": 80}
    score = weighted_score(bd)
    assert 80 <= score <= 92


def test_byok_api_key_is_isolated_per_user_and_encrypted(tmp_path: Path, monkeypatch) -> None:
    import backend.main as main_mod
    from backend.config import Settings

    s = Settings(
        root=tmp_path,
        gemini_api_key="HOST_SECRET_KEY_SHOULD_NOT_BE_USED",
        gemini_model="gemini-3.5-flash-lite",
        app_secret="test-secret-byok-key",
        app_host="127.0.0.1",
        app_port=8765,
        session_ttl_hours=24,
        db_path=tmp_path / "byok.db",
        uploads_dir=tmp_path / "uploads",
        frontend_dist=tmp_path / "dist",
        allow_global_gemini_key=False,
    )
    s.uploads_dir.mkdir(parents=True, exist_ok=True)
    db = MeridianDB(s.db_path)
    monkeypatch.setattr(main_mod, "_ctx", lambda: (s, db))
    client = TestClient(app)

    u1 = client.post("/api/auth/signup", json={"full_name": "Alice", "email": "alice@example.com", "password": "password123"}).json()
    u2 = client.post("/api/auth/signup", json={"full_name": "Bob", "email": "bob@example.com", "password": "password123"}).json()
    h1 = {"Authorization": f"Bearer {u1['token']}"}
    h2 = {"Authorization": f"Bearer {u2['token']}"}

    # Neither user sees or inherits the host's key
    assert client.get("/api/settings/status", headers=h1).json()["ai_configured"] is False
    assert client.get("/api/settings/status", headers=h2).json()["ai_configured"] is False

    # Alice saves her own key
    fake_key = "AIzaSyFakeTestKey1234567890"
    saved = client.post("/api/settings/gemini-key", headers=h1, json={"gemini_api_key": fake_key})
    assert saved.status_code == 200
    assert saved.json()["has_own_key"] is True
    assert fake_key not in saved.text  # Never echo raw key back

    # Stored encrypted in SQLite (not plaintext!)
    raw_enc = db.get_user_gemini_key_enc(u1["user"]["id"])
    assert raw_enc and fake_key not in raw_enc

    # Bob is still completely isolated
    assert client.get("/api/settings/status", headers=h2).json()["ai_configured"] is False
    assert client.get("/api/settings/status", headers=h2).json()["has_own_key"] is False

    # Key persists across logout & fresh login
    login_again = client.post("/api/auth/login", json={"email": "alice@example.com", "password": "password123"}).json()
    h1_new = {"Authorization": f"Bearer {login_again['token']}"}
    st = client.get("/api/settings/status", headers=h1_new).json()
    assert st["ai_configured"] is True
    assert st["ai_key_hint"] == "AIza…7890"

    # Alice can delete her key anytime
    assert client.delete("/api/settings/gemini-key", headers=h1_new).status_code == 200
    assert client.get("/api/settings/status", headers=h1_new).json()["has_own_key"] is False
