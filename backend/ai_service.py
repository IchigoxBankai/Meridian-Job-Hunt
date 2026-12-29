"""Gemini AI services: Resume analysis, Search query generation, Weighted Job Matching, and Career Assistant."""

from __future__ import annotations

import logging
import re
import time
from typing import Any

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from backend.db import DEFAULT_MATCH_WEIGHTS

logger = logging.getLogger(__name__)


class ResumeExtraction(BaseModel):
    full_name: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    education: list[str] = Field(default_factory=list)
    work_experience: list[str] = Field(default_factory=list)
    internship_experience: list[str] = Field(default_factory=list)
    technical_skills: list[str] = Field(default_factory=list)
    programming_languages: list[str] = Field(default_factory=list)
    frameworks: list[str] = Field(default_factory=list)
    tools: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    projects: list[str] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    keywords: list[str] = Field(default_factory=list)
    potential_job_roles: list[str] = Field(default_factory=list)
    experience_level: str = "fresher"
    ai_summary: str = ""


class SearchQueriesOutput(BaseModel):
    queries: list[str] = Field(default_factory=list, description="2-3 concise job search titles best suited to the user")


class MatchBreakdown(BaseModel):
    skills: int = Field(ge=0, le=100)
    experience: int = Field(ge=0, le=100)
    title: int = Field(ge=0, le=100)
    education: int = Field(ge=0, le=100)
    location: int = Field(ge=0, le=100)
    employment_type: int = Field(ge=0, le=100)
    salary: int = Field(ge=0, le=100)
    work_arrangement: int = Field(ge=0, le=100)


class AIMatchOutput(BaseModel):
    breakdown: MatchBreakdown
    why_matches: str = Field(description="2-3 grounded sentences explaining why this job matches or does not match the candidate")
    matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    concerns: list[str] = Field(default_factory=list, description="Potential gaps, missing salary disclosure, seniority mismatch, or location issues")


def _client(api_key: str) -> genai.Client | None:
    if not api_key or api_key == "your_gemini_api_key_here":
        return None
    return genai.Client(api_key=api_key)


def _call_json(client: genai.Client, model: str, prompt: str, schema: type[BaseModel]) -> BaseModel:
    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            resp = client.models.generate_content(
                model=model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=schema,
                    temperature=0.2,
                ),
            )
            return schema.model_validate_json(resp.text or "{}")
        except Exception as exc:
            last_exc = exc
            msg = str(exc)
            if any(k in msg for k in ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED")) and attempt < 2:
                time.sleep(2 ** (attempt + 1))
                continue
            raise
    raise last_exc  # pragma: no cover


def recommendation_for_score(score: int) -> str:
    if score >= 80:
        return "Excellent Match"
    if score >= 65:
        return "Good Match"
    if score >= 45:
        return "Partial Match"
    return "Low Match"


def weighted_score(breakdown: dict[str, int], weights: dict[str, int] | None = None) -> int:
    w = weights or DEFAULT_MATCH_WEIGHTS
    total_w = sum(max(0, int(w.get(k, 0))) for k in DEFAULT_MATCH_WEIGHTS)
    if total_w <= 0:
        w = DEFAULT_MATCH_WEIGHTS
        total_w = sum(w.values())
    acc = sum(max(0, min(100, int(breakdown.get(k, 50)))) * max(0, int(w.get(k, 0))) for k in DEFAULT_MATCH_WEIGHTS)
    return max(0, min(100, round(acc / total_w)))


def heuristic_analyze_resume(text: str) -> dict[str, Any]:
    low = text.lower()
    langs = [s for s in ["JavaScript", "TypeScript", "Python", "Java", "C++", "SQL", "HTML5", "CSS3", "Dart", "Go"] if re.search(rf"\b{re.escape(s.lower())}\b", low)]
    fws = [s for s in ["React.js", "React", "Next.js", "Node.js", "Express.js", "Tailwind CSS", "FastAPI", "Django", "Flask", "Spring Boot", "Flutter"] if re.search(rf"\b{re.escape(s.lower())}\b", low)]
    tools = [s for s in ["Git", "GitHub", "Firebase", "MongoDB", "PostgreSQL", "Docker", "AWS", "Postman", "Vite", "VS Code", "Chrome DevTools"] if re.search(rf"\b{re.escape(s.lower())}\b", low)]
    tech = list(dict.fromkeys(langs + fws + ["REST APIs"] if "rest api" in low else langs + fws))

    roles: list[str] = []
    if any(k in low for k in ("react", "frontend", "front-end", "css")):
        roles.extend(["Frontend Developer", "React Developer", "Junior Web Developer", "UI Developer"])
    if "javascript" in low or "typescript" in low:
        roles.append("JavaScript Developer")
    if "node" in low or "full-stack" in low or "full stack" in low:
        roles.append("Full Stack Developer")
    if "python" in low:
        roles.extend(["Python Developer", "Backend Developer"])
    if not roles:
        roles = ["Software Developer", "Associate Software Developer"]

    email_m = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", text)
    phone_m = re.search(r"(?:\+91[\s-]?)?[6-9]\d{9}", text)
    is_fresher = any(k in low for k in ("candidate", "b.sc", "b.tech", "2025", "2026", "2027", "student", "fresher"))

    return {
        "full_name": text.splitlines()[0].strip()[:60] if text.splitlines() else "",
        "email": email_m.group(0) if email_m else "",
        "phone": phone_m.group(0) if phone_m else "",
        "location": "Mumbai" if "mumbai" in low else ("Bengaluru" if "bengaluru" in low or "bangalore" in low else ""),
        "education": [],
        "work_experience": [],
        "internship_experience": [],
        "technical_skills": tech[:12],
        "programming_languages": langs[:8],
        "frameworks": fws[:8],
        "tools": tools[:10],
        "soft_skills": [],
        "projects": [],
        "certifications": [],
        "keywords": tech[:12],
        "potential_job_roles": list(dict.fromkeys(roles))[:6],
        "experience_level": "fresher" if is_fresher else "1-3",
        "ai_summary": "Parsed locally while AI service was unavailable. Review and edit the extracted fields below, or click Re-analyze with AI.",
        "source": "heuristic",
    }


def analyze_resume_with_ai(api_key: str, model: str, text: str) -> dict[str, Any]:
    client = _client(api_key)
    if not client:
        return heuristic_analyze_resume(text)

    prompt = f"""Extract structured facts from this resume for a job discovery platform.

STRICT RULES:
- Never invent qualifications, work experience, certifications, contact details, or skills not present in the resume.
- If a section is absent (e.g., no formal work experience), leave its list empty.
- Suggest 4-6 realistic potential job roles strictly grounded in the resume's actual skills and level.
- experience_level must be one of: fresher, internship, lt_1, 1_3, 3_5, 5_plus.
- ai_summary: 2-3 crisp sentences summarizing their real background.

RESUME TEXT:
{text[:12000]}
"""
    try:
        res = _call_json(client, model, prompt, ResumeExtraction)
        data = res.model_dump()
        data["source"] = "ai"
        return data
    except Exception as exc:
        logger.warning("Gemini resume analysis failed; using local fallback: %s", exc)
        return heuristic_analyze_resume(text)


def generate_search_queries(api_key: str, model: str, user: dict[str, Any], prefs: dict[str, Any], resume_analysis: dict[str, Any]) -> list[str]:
    base_titles = list(dict.fromkeys(
        [t.strip() for t in (prefs.get("preferred_job_titles") or []) if t.strip()]
        + [t.strip() for t in (prefs.get("alternative_job_titles") or []) if t.strip()]
        + [t.strip() for t in (resume_analysis.get("potential_job_roles") or []) if t.strip()]
    ))
    client = _client(api_key)
    if not client or not base_titles:
        return base_titles[:3] or ["Software Developer"]

    prompt = f"""Generate up to 3 best job search keywords for Naukri, LinkedIn, and Indeed based strictly on the user's preferences and resume.
Keep each query concise (2-4 words, e.g. 'React Developer', 'Frontend Developer', 'Junior Web Developer').

Preferred titles: {prefs.get('preferred_job_titles', [])}
Alternative titles: {prefs.get('alternative_job_titles', [])}
Resume-suggested titles: {resume_analysis.get('potential_job_roles', [])}
Experience level: {prefs.get('experience_level')}
Top skills: {prefs.get('technical_skills', [])[:10]}
Employment types: {prefs.get('employment_types', [])}
"""
    try:
        res = _call_json(client, model, prompt, SearchQueriesOutput)
        cleaned = [q.strip() for q in res.queries if q.strip()]
        return cleaned[:3] if cleaned else base_titles[:3]
    except Exception as exc:
        logger.warning("Search query generation fallback: %s", exc)
        return base_titles[:3]


def heuristic_match_job(user: dict[str, Any], prefs: dict[str, Any], skills: list[str], job: dict[str, Any]) -> dict[str, Any]:
    title_l = (job.get("title") or "").lower()
    desc_l = (job.get("description") or "").lower()
    loc_l = (job.get("location") or "").lower()
    haystack = f"{title_l} {desc_l}"

    matched_skills = [s for s in skills if re.search(rf"\b{re.escape(s.lower())}\b", haystack)]
    skill_score = min(100, 35 + len(matched_skills) * 14) if skills else 55

    titles = [t.lower() for t in prefs.get("preferred_job_titles", []) + prefs.get("alternative_job_titles", [])]
    title_tokens = {w for t in titles for w in re.findall(r"[a-z0-9]{3,}", t)}
    title_hits = sum(1 for w in title_tokens if w in title_l)
    title_score = min(100, 30 + title_hits * 28) if title_tokens else 55

    exp_score = 72
    if prefs.get("experience_level") in {"fresher", "internship", "lt_1"}:
        if any(w in title_l for w in ("senior", "sr.", "lead", "principal", "staff", "architect", "manager")):
            exp_score = 20
        elif any(w in title_l for w in ("junior", "jr", "intern", "trainee", "associate", "fresher")):
            exp_score = 92

    pref_locs = [l.lower() for l in prefs.get("preferred_cities", []) + prefs.get("preferred_states", [])]
    if user.get("city"):
        pref_locs.append(user["city"].lower())
    if prefs.get("anywhere_in_india") or any(l and l in loc_l for l in pref_locs) or "remote" in loc_l:
        loc_score = 90
    else:
        loc_score = 45

    jm = job.get("work_mode", "unknown")
    wa_score = 88 if (jm in prefs.get("work_arrangements", [])) else (60 if jm == "unknown" else 30)

    jt = job.get("employment_type", "unknown")
    et_score = 88 if (jt in prefs.get("employment_types", [])) else (62 if jt == "unknown" else 35)

    sal_score = 60 if not job.get("salary_text") else 78
    edu_score = 70

    breakdown = {
        "skills": skill_score,
        "experience": exp_score,
        "title": title_score,
        "education": edu_score,
        "location": loc_score,
        "employment_type": et_score,
        "salary": sal_score,
        "work_arrangement": wa_score,
    }
    score = weighted_score(breakdown, prefs.get("match_weights"))
    concerns: list[str] = []
    if not job.get("salary_text"):
        concerns.append("Salary not disclosed on the listing.")
    if exp_score <= 30:
        concerns.append("Role appears more senior than your selected experience level.")
    if not job.get("description"):
        concerns.append("Full job description was not returned by the source board.")
    if loc_score < 60:
        concerns.append(f"Listed location ({job.get('location') or 'unspecified'}) may be outside your preferred locations.")

    why = (
        f"Matched skills: {', '.join(matched_skills[:5])}. " if matched_skills else ""
    ) + (
        f"Title alignment score is {title_score}/100 and location fit is {loc_score}/100. "
        "(Computed locally while AI service was unavailable.)"
    )

    return {
        "match_score": score,
        "recommendation": recommendation_for_score(score),
        "match_source": "heuristic",
        "why_matches": why,
        "matched_skills": matched_skills[:8],
        "missing_skills": [],
        "concerns": concerns[:4],
        "breakdown": breakdown,
    }


def match_job_with_ai(
    api_key: str,
    model: str,
    user: dict[str, Any],
    prefs: dict[str, Any],
    resume_text: str,
    skills: list[str],
    job: dict[str, Any],
) -> dict[str, Any]:
    client = _client(api_key)
    if not client or not resume_text.strip():
        return heuristic_match_job(user, prefs, skills, job)

    prompt = f"""Score how well this real job listing matches the candidate using strict grounding.

RULES:
- Never invent salary, requirements, company facts, or candidate skills.
- Keep explanations concise, honest, and grounded strictly in the resume + job description below.
- If the job description is sparse or salary is undisclosed, explicitly note it in `concerns`.
- Do NOT inflate scores just because the job title matches.

CANDIDATE:
- Location: {user.get('city')}, {user.get('state')}, {user.get('country')}
- Education: {user.get('highest_qualification')} ({user.get('graduation_year')})
- Preferred titles: {prefs.get('preferred_job_titles')} / Alt: {prefs.get('alternative_job_titles')}
- Experience level: {prefs.get('experience_level')} (min req: {prefs.get('min_experience_years')} yrs)
- Employment types: {prefs.get('employment_types')}
- Work arrangements: {prefs.get('work_arrangements')}
- Preferred locations: {prefs.get('preferred_cities')} (Anywhere in India: {prefs.get('anywhere_in_india')}, Relocate: {prefs.get('willing_to_relocate')})
- Salary expectation: {prefs.get('salary_currency')} {prefs.get('salary_min')}–{prefs.get('salary_max')} ({prefs.get('salary_period')}, negotiable: {prefs.get('salary_negotiable')})
- Skills: {skills}

RESUME:
{resume_text[:5500]}

JOB LISTING:
- Title: {job.get('title')}
- Company: {job.get('company')}
- Location: {job.get('location')}
- Work mode: {job.get('work_mode')}
- Employment type: {job.get('employment_type')}
- Experience stated: {job.get('experience_text') or 'Not specified'}
- Salary stated: {job.get('salary_text') or 'Not disclosed'}
- Sources: {[s.get('platform') for s in job.get('sources', [])]}
- Description:
{(job.get('description') or 'Full description not provided by board.')[:5000]}
"""
    try:
        res = _call_json(client, model, prompt, AIMatchOutput)
        breakdown = res.breakdown.model_dump()
        score = weighted_score(breakdown, prefs.get("match_weights"))
        return {
            "match_score": score,
            "recommendation": recommendation_for_score(score),
            "match_source": "ai",
            "why_matches": res.why_matches,
            "matched_skills": res.matched_skills[:8],
            "missing_skills": res.missing_skills[:6],
            "concerns": res.concerns[:5],
            "breakdown": breakdown,
        }
    except Exception as exc:
        logger.warning("AI match failed for job %s; falling back: %s", job.get("id"), exc)
        return heuristic_match_job(user, prefs, skills, job)


def chat_with_assistant(
    api_key: str,
    model: str,
    *,
    user: dict[str, Any],
    prefs: dict[str, Any],
    resume_text: str,
    resume_analysis: dict[str, Any],
    history: list[dict[str, Any]],
    question: str,
    job_context: dict[str, Any] | None = None,
) -> str:
    client = _client(api_key)
    if not client:
        return (
            "The AI Career Assistant requires a configured GEMINI_API_KEY on the server. "
            "Add it in Settings or your server `.env` file and try again."
        )

    job_block = ""
    if job_context:
        job_block = f"""
ATTACHED JOB LISTING:
- Title: {job_context.get('title')} at {job_context.get('company')} ({job_context.get('location')})
- Match Score: {job_context.get('match_score')}% ({job_context.get('recommendation')})
- Why matches: {job_context.get('why_matches')}
- Missing skills: {job_context.get('missing_skills')}
- Concerns: {job_context.get('concerns')}
- Salary: {job_context.get('salary_text') or 'Not disclosed'}
- Description snippet: {(job_context.get('description') or '')[:2200]}
"""

    convo = "\n".join(f"{m['role'].upper()}: {m['content']}" for m in history[-8:])
    prompt = f"""You are Meridian AI, a sharp, honest career discovery assistant.
Focus strictly on job discovery, match explanations, missing skills, search title suggestions, resume improvements, and career path advice.
Never invent skills, degrees, salaries, or job requirements. Give clear, concise, actionable answers using short bullet points where helpful.

CANDIDATE PROFILE:
- Name: {user.get('full_name')}
- Location: {user.get('city')}, {user.get('country')}
- Education: {user.get('highest_qualification')}
- Preferred titles: {prefs.get('preferred_job_titles')}
- Experience level: {prefs.get('experience_level')}
- Skills: {prefs.get('technical_skills')} | {prefs.get('programming_languages')} | {prefs.get('frameworks')}
- Work modes: {prefs.get('work_arrangements')} | Types: {prefs.get('employment_types')}

RESUME SUMMARY:
{resume_analysis.get('ai_summary', '')}
RESUME EXCERPT:
{resume_text[:3500]}
{job_block}

RECENT CONVERSATION:
{convo}

USER QUESTION: {question}
"""
    try:
        resp = client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(temperature=0.4),
        )
        return (resp.text or "").strip() or "I could not generate a response right now. Please try rephrasing."
    except Exception as exc:
        logger.warning("Assistant chat failed: %s", exc)
        return f"AI service is temporarily unavailable ({str(exc)[:100]}). Please try again in a moment."
