# Meridian — AI-Powered Job Discovery Platform

**Meridian** is a full-stack AI-powered **Job Discovery and Recommendation Platform** designed to help candidates discover relevant openings from **Naukri**, **LinkedIn**, and **Indeed** in one unified workspace.

> Meridian is strictly a **job discovery platform** — it never auto-applies to jobs. Every listing preserves its verified original source URL(s).

---

## Key Capabilities

- **Authentication & Multi-Step Onboarding:** Sign up, login, forgot/reset password, persistent sessions, protected routes, and a 4-step onboarding wizard with auto-save (Personal Info, Job Preferences, Skills & Qualifications, Additional Preferences).
- **Resume Upload, Preview & AI Analysis:** Upload PDF or DOCX resumes, preview inline, replace/delete, extract 12 structured fields (skills, languages, frameworks, tools, projects, education, certifications, potential roles, experience level) via Gemini AI, review/edit extracted data, and apply directly to profile preferences.
- **Modular 3-Source Connector Architecture:** Independent connectors for **Naukri**, **LinkedIn**, and **Indeed** (`backend/connectors/`) with normalized schemas, error isolation, honest connection statuses, and **cross-platform duplicate consolidation** that retains every verified source link.
- **Live Discovery Progress:** Real backend stage events (*Understanding your profile → Analysing resume → Searching Naukri/LinkedIn/Indeed → Removing duplicates → Calculating AI match scores → Preparing recommendations*).
- **Grounded AI Match Scoring (`0–100`):** Weighted scoring across 8 configurable dimensions (`skills`, `experience`, `title`, `education`, `location`, `employment_type`, `salary`, `work_arrangement`), cached by `(user_id, job_id, profile_version, desc_hash)` to avoid redundant LLM calls. Every job includes *Why this job matches you*, *Missing skills*, *Potential concerns*, and *Overall recommendation*.
- **Full SaaS Workspace:** Editorial off-white/charcoal/emerald UI with collapsible 8-item sidebar: **Overview**, **Discover Jobs** (11 filters, 4 sorts, pagination), **Saved Jobs** (notes, viewed, applied externally), **Job Tracker** (7 statuses), **Resume & AI Analysis**, **AI Career Assistant** (grounded chat + attach job context), **My Profile**, and **Settings** (weights, sources, password change, account deletion).

---

## Architecture & Firebase Deployment

- **Local Out-of-the-Box Runtime:** Runs immediately with multi-user `scrypt` + HMAC session auth, SQLite persistence mirroring the Firestore collections (`users`, `userPreferences`, `resumes`, `jobs`, `jobMatches`, `savedJobs`, `jobTracking`, `searchHistory`, `notifications`), and private per-user local file storage (`data/uploads/<user_id>/`).
- **Firebase Deployment Files Included:**
  - `firebase/firestore.rules`
  - `firebase/storage.rules`
  - `firebase/firestore.indexes.json`
- **Tech Stack:** React 19, TypeScript, React Router, Tailwind CSS v4, FastAPI, Python 3.13, SQLite, `google-genai`, `python-jobspy`, `pypdf`, `python-docx`.

---

## Environment Variables (`.env`)

Copy `.env.example` to `.env` (secrets remain server-side only):

| Variable | Description |
| --- | --- |
| `ALLOW_GLOBAL_GEMINI_KEY` | Default: `false` (each user brings their own free Gemini key encrypted per account!) |
| `GEMINI_API_KEY` | Optional host key (only used if `ALLOW_GLOBAL_GEMINI_KEY=true`) |
| `GEMINI_MODEL` | Default: `gemini-3.5-flash-lite` |
| `APP_SECRET` | Secret key for signing session tokens & encrypting per-user API keys |
| `NAUKRI_API_KEY` / `LINKEDIN_RAPIDAPI_KEY` / `INDEED_PUBLISHER_ID` | Optional authorized job-data provider keys |
| `FIREBASE_*` | Optional Firebase Cloud deployment credentials |

---

## Deploy Live (Docker / Render)

Meridian ships with [Dockerfile](Dockerfile), [.dockerignore](.dockerignore) (excludes your local `.env`, `data/`, and `resume/`), and [render.yaml](render.yaml) (with `ALLOW_GLOBAL_GEMINI_KEY=false` and a persistent disk mounted at `/app/data` so user accounts, preferences, resumes, saved jobs, tracker records, and encrypted API keys survive restarts).

1. Initialize Git and push this folder to a GitHub repository (`.gitignore` already excludes `.env`, `data/`, and `resume/`).
2. In **Render** (https://render.com), click **New → Blueprint** and select your GitHub repo.
3. Render builds the Docker image, auto-generates `APP_SECRET`, mounts the persistent `/app/data` disk, and gives you a live HTTPS URL!
4. Every visitor signs up, adds their own free Gemini API key (`https://aistudio.google.com/apikey`), and keeps all their data saved whenever they close and reopen the app.

---

## Quick Start

### Windows (One Click)
```powershell
.\scripts\start_app.bat
```
Opens **http://127.0.0.1:8765**.

### Manual Run
```powershell
# Frontend build
cd frontend
npm install
npm run build
cd ..

# Backend server (serves API + React SPA)
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8765
```

### Run Tests
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
