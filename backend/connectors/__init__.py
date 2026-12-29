"""Modular job-source connector package."""

from backend.connectors.aggregator import deduplicate_jobs, run_all_connectors
from backend.connectors.base import ConnectorQuery, ConnectorResult, JobConnector, NormalizedJob

__all__ = [
    "ConnectorQuery",
    "ConnectorResult",
    "JobConnector",
    "NormalizedJob",
    "deduplicate_jobs",
    "run_all_connectors",
]
