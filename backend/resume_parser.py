"""Reliable PDF, DOCX, and plain-text resume extraction."""

from __future__ import annotations

from pathlib import Path


def extract_resume_text(path: Path) -> str:
    if not path.exists():
        raise FileNotFoundError(f"Resume file not found: {path}")

    suffix = path.suffix.lower()
    if suffix == ".pdf":
        from pypdf import PdfReader

        reader = PdfReader(str(path))
        pages = [page.extract_text() or "" for page in reader.pages]
        text = "\n".join(pages).strip()
    elif suffix in {".docx", ".doc"}:
        from docx import Document

        doc = Document(str(path))
        chunks = [p.text for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                vals = [c.text.strip() for c in row.cells if c.text.strip()]
                if vals:
                    chunks.append(" | ".join(vals))
        text = "\n".join(chunks).strip()
    elif suffix in {".txt", ".md"}:
        text = path.read_text(encoding="utf-8", errors="ignore").strip()
    else:
        raise ValueError(f"Unsupported file type '{suffix}'. Please upload a PDF or DOCX resume.")

    if not text:
        raise ValueError(
            "No selectable text was found in this file. If it is a scanned image PDF, please upload a text-based PDF or DOCX."
        )
    return text
