"""LinkedIn job source connector."""

from __future__ import annotations

import logging

from backend.connectors.base import (
    ConnectorQuery,
    ConnectorResult,
    JobConnector,
    NormalizedJob,
    clean_str,
    extract_experience_text,
    format_salary,
    infer_employment_type,
    infer_work_mode,
)

logger = logging.getLogger(__name__)


class LinkedInConnector(JobConnector):
    source_name = "linkedin"
    supported_filters = ["keywords", "location", "remote_only", "employment_type", "posting_age_days"]

    def __init__(self, api_key: str = "") -> None:
        self.api_key = api_key

    def search(self, query: ConnectorQuery) -> ConnectorResult:
        from jobspy import scrape_jobs

        jobs: list[NormalizedJob] = []
        errors: list[str] = []
        hours_old = max(24, query.posting_age_days * 24)
        jt = None
        if len(query.employment_types) == 1 and query.employment_types[0] in {"fulltime", "parttime", "internship", "contract"}:
            jt = query.employment_types[0]

        for kw in query.keywords[:3]:
            try:
                df = scrape_jobs(
                    site_name=["linkedin"],
                    search_term=kw,
                    location=query.location or "India",
                    results_wanted=query.results_per_keyword,
                    hours_old=hours_old,
                    is_remote=query.remote_only,
                    job_type=jt,
                    linkedin_fetch_description=True,
                )
                if df is None or df.empty:
                    continue
                for _, row in df.iterrows():
                    url = clean_str(row.get("job_url"))
                    title = clean_str(row.get("title"))
                    company = clean_str(row.get("company"))
                    if not (url and title and company):
                        continue
                    loc = clean_str(row.get("location")) or query.location
                    desc = clean_str(row.get("description"))
                    sal_txt, sal_min, sal_max, cur = format_salary(row)
                    jobs.append(
                        NormalizedJob(
                            title=title,
                            company=company,
                            company_logo=clean_str(row.get("company_logo")),
                            location=loc,
                            primary_source=self.source_name,
                            original_url=url,
                            external_id=clean_str(row.get("id")),
                            work_mode=infer_work_mode(title, loc, desc, row.get("is_remote")),
                            employment_type=infer_employment_type(title, desc, clean_str(row.get("job_type"))),
                            experience_text=extract_experience_text(desc, row),
                            salary_text=sal_txt,
                            salary_min=sal_min,
                            salary_max=sal_max,
                            salary_currency=cur,
                            description=desc,
                            posted_at=clean_str(row.get("date_posted")),
                        )
                    )
            except Exception as exc:
                logger.warning("LinkedIn search failed for '%s': %s", kw, exc)
                errors.append(str(exc)[:120])

        if errors and not jobs:
            return ConnectorResult(
                source=self.source_name,
                status="unavailable",
                error=errors[0],
                note="LinkedIn rate-limited or blocked public access. Configure LINKEDIN_RAPIDAPI_KEY for authorized data access.",
                supported_filters=self.supported_filters,
            )
        return ConnectorResult(
            source=self.source_name,
            status="partial" if errors else "connected",
            jobs=jobs,
            error=errors[0] if errors else "",
            note="Some LinkedIn descriptions may be partial due to rate limits (429)." if errors else "",
            supported_filters=self.supported_filters,
        )
