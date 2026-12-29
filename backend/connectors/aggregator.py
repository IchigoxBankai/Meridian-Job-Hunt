"""Connector orchestrator & multi-platform duplicate consolidation."""

from __future__ import annotations

import re
from typing import Any, Callable

from backend.config import Settings
from backend.connectors.base import ConnectorQuery, ConnectorResult, JobConnector, NormalizedJob, normalize_company, normalize_text
from backend.connectors.indeed import IndeedConnector
from backend.connectors.linkedin import LinkedInConnector
from backend.connectors.naukri import NaukriConnector


def _token_set(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]{3,}", (text or "").lower()) if w not in {"the", "and", "for", "with", "you", "will", "are", "this", "that"}}


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union else 0.0


def deduplicate_jobs(raw_jobs: list[NormalizedJob]) -> list[dict[str, Any]]:
    """Consolidate duplicate listings across Naukri, LinkedIn & Indeed while preserving all verified links."""
    clusters: list[dict[str, Any]] = []

    for job in raw_jobs:
        d = job.to_dict()
        d_tokens = _token_set(d.get("description", "")[:1200])
        matched_cluster: dict[str, Any] | None = None

        for existing in clusters:
            # 1. Exact dedup hash or exact URL match
            if existing["dedup_hash"] == d["dedup_hash"] or existing["original_url"] == d["original_url"]:
                matched_cluster = existing
                break
            # 2. Same normalized company + very close title & overlapping description (multi-platform duplicate)
            if existing["normalized_company"] == d["normalized_company"]:
                same_title = existing["normalized_title"] == d["normalized_title"]
                sim_title = _jaccard(_token_set(existing["normalized_title"]), _token_set(d["normalized_title"])) >= 0.8
                sim_desc = _jaccard(existing["_tokens"], d_tokens) >= 0.72
                if (same_title and (not d_tokens or not existing["_tokens"] or sim_desc)) or (sim_title and sim_desc):
                    # Avoid merging distinct cities when both specify non-empty different cities
                    e_loc = normalize_text(existing.get("location", ""))
                    d_loc = normalize_text(d.get("location", ""))
                    if not (e_loc and d_loc and e_loc != d_loc and e_loc.split(" ")[0] != d_loc.split(" ")[0]):
                        matched_cluster = existing
                        break

        if matched_cluster is not None:
            # Retain all verified source links
            seen_src = {(s["platform"], s["url"]) for s in matched_cluster["sources"]}
            for s in d["sources"]:
                if (s["platform"], s["url"]) not in seen_src:
                    matched_cluster["sources"].append(s)
                    seen_src.add((s["platform"], s["url"]))
            if len(d.get("description", "")) > len(matched_cluster.get("description", "")):
                matched_cluster["description"] = d["description"]
                matched_cluster["_tokens"] = d_tokens
            if not matched_cluster.get("salary_text") and d.get("salary_text"):
                matched_cluster["salary_text"] = d["salary_text"]
                matched_cluster["salary_min"] = d["salary_min"]
                matched_cluster["salary_max"] = d["salary_max"]
            if not matched_cluster.get("company_logo") and d.get("company_logo"):
                matched_cluster["company_logo"] = d["company_logo"]
            if not matched_cluster.get("posted_at") and d.get("posted_at"):
                matched_cluster["posted_at"] = d["posted_at"]
            if matched_cluster.get("work_mode") == "unknown" and d.get("work_mode") != "unknown":
                matched_cluster["work_mode"] = d["work_mode"]
            if matched_cluster.get("employment_type") == "unknown" and d.get("employment_type") != "unknown":
                matched_cluster["employment_type"] = d["employment_type"]
        else:
            d["_tokens"] = d_tokens
            clusters.append(d)

    for c in clusters:
        c.pop("_tokens", None)
    return clusters


def run_all_connectors(
    settings: Settings,
    enabled_sources: list[str],
    query: ConnectorQuery,
    on_stage: Callable[[str, str], None] | None = None,
) -> tuple[list[NormalizedJob], dict[str, Any]]:
    registry: dict[str, JobConnector] = {
        "naukri": NaukriConnector(api_key=settings.naukri_api_key),
        "linkedin": LinkedInConnector(api_key=settings.linkedin_rapidapi_key),
        "indeed": IndeedConnector(publisher_id=settings.indeed_publisher_id),
    }
    all_jobs: list[NormalizedJob] = []
    source_statuses: dict[str, Any] = {}

    for source_key in ("naukri", "linkedin", "indeed"):
        if source_key not in enabled_sources:
            source_statuses[source_key] = {
                "source": source_key,
                "status": "disabled",
                "count": 0,
                "error": "",
                "note": "Disabled in your preferences.",
            }
            continue
        if on_stage:
            on_stage(f"Searching {source_key.title()}...", source_key)
        result: ConnectorResult = registry[source_key].search(query)
        all_jobs.extend(result.jobs)
        source_statuses[source_key] = result.status_dict()

    return all_jobs, source_statuses
