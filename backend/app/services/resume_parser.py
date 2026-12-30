"""
SmartHire AI — Hybrid Resume Parser
Extracts layout-aware text from PDF, DOCX, and plain-text resumes, then performs
structured extraction using Gemini / Groq LLMs with a deterministic, section-aware
parser as fallback and schema normalizer.
"""

import base64
from datetime import datetime
import json
import logging
import os
import re
from typing import Any, Dict, List, Optional, Tuple
import xml.etree.ElementTree as ET
import zipfile

import httpx
from pypdf import PdfReader

from app.core.config import settings

logger = logging.getLogger(__name__)

# Canonical skill casing & categorization for normalization and deterministic fallback
SKILL_CATALOG: Dict[str, List[str]] = {
    "Languages": [
        "Python", "JavaScript", "TypeScript", "Java", "C", "C++", "C#", "Go", "Rust",
        "Ruby", "PHP", "Swift", "Kotlin", "SQL", "HTML", "CSS", "Scala", "R", "Bash",
    ],
    "Frameworks & Libraries": [
        "React", "Next.js", "Vue.js", "Angular", "Svelte", "Tailwind CSS", "Redux", "Zustand",
        "Bootstrap", "Sass", "Webpack", "Vite", "FastAPI", "Django", "Flask",
        "Node.js", "Express.js", "NestJS", "Spring Boot", "ASP.NET", "GraphQL",
        "REST APIs", "Microservices", "gRPC", "WebSockets", "WebRTC", "Flutter", "React Native",
    ],
    "Databases": [
        "PostgreSQL", "MySQL", "MongoDB", "Redis", "SQLite", "Cassandra",
        "Elasticsearch", "DynamoDB", "Snowflake", "Supabase", "Prisma", "Pinecone",
        "Qdrant", "ChromaDB", "Firebase",
    ],
    "Cloud & Infrastructure": [
        "Docker", "Kubernetes", "AWS", "Azure", "GCP", "CI/CD", "GitHub Actions",
        "Terraform", "Ansible", "Jenkins", "Linux", "Nginx", "Cloudflare", "Vercel",
        "Serverless", "Kafka", "RabbitMQ", "Celery", "Prometheus", "Grafana",
    ],
    "AI & Data": [
        "PyTorch", "TensorFlow", "Scikit-Learn", "OpenCV", "MediaPipe", "Pandas", "NumPy",
        "XGBoost", "LightGBM", "ARIMA", "LSTM", "GRU", "Hugging Face",
        "LangChain", "LangGraph", "Whisper", "PySpark", "Power BI", "Tableau",
    ],
    "Engineering & Practices": [
        "Machine Learning", "Deep Learning", "NLP", "Computer Vision", "LLM", "RAG",
        "Prompt Engineering", "Data Analysis", "Time-Series Forecasting",
        "Problem Solving", "System Design", "Agile", "Scrum", "Git",
        "Object-Oriented Programming", "Unit Testing", "Playwright", "Pytest", "Jest", "Vitest",
        "JWT", "OAuth", "Leadership", "Team Collaboration", "Communication", "Time Management",
    ],
}

TECH_CATEGORY_NAMES = {"Languages", "Frameworks & Libraries", "Databases", "Cloud & Infrastructure", "AI & Data"}

KNOWN_SKILLS: List[str] = [skill for items in SKILL_CATALOG.values() for skill in items]

SKILL_ALIASES: Dict[str, str] = {
    "js": "JavaScript",
    "ts": "TypeScript",
    "reactjs": "React",
    "react.js": "React",
    "nextjs": "Next.js",
    "vuejs": "Vue.js",
    "nodejs": "Node.js",
    "express": "Express.js",
    "postgres": "PostgreSQL",
    "mongo": "MongoDB",
    "k8s": "Kubernetes",
    "golang": "Go",
    "rest api": "REST APIs",
    "restful api": "REST APIs",
    "restful apis": "REST APIs",
    "oop": "Object-Oriented Programming",
    "ml": "Machine Learning",
    "dl": "Deep Learning",
    "llms": "LLM",
    "tailwind": "Tailwind CSS",
    "tailwindcss": "Tailwind CSS",
    "github action": "GitHub Actions",
    "scikit learn": "Scikit-Learn",
    "sklearn": "Scikit-Learn",
    "websocket": "WebSockets",
    "huggingface": "Hugging Face",
    "time series forecasting": "Time-Series Forecasting",
}

CANONICAL_BY_LOWER: Dict[str, str] = {
    **{s.lower(): s for s in KNOWN_SKILLS},
    **SKILL_ALIASES,
}

TECH_SKILLS_LOWER = {
    skill.lower()
    for cat, items in SKILL_CATALOG.items()
    if cat in TECH_CATEGORY_NAMES
    for skill in items
}

NON_TECH_SKILLS_LOWER = {
    skill.lower()
    for skill in SKILL_CATALOG["Engineering & Practices"]
}

STOP_SKILL_TOKENS = {
    "and", "or", "with", "using", "skills", "tools", "frameworks", "languages",
    "databases", "cloud", "libraries", "technologies", "methodologies", "concepts",
    "etc", "basics", "fundamentals", "experience", "including",
}

SECTION_PATTERNS: Dict[str, Tuple[str, ...]] = {
    "summary": ("summary", "professional summary", "career summary", "profile", "objective", "career objective", "about me"),
    "skills": (
        "skills", "technical skills", "core skills", "core technical skills",
        "core competencies", "skills & tools", "technical skills & tools",
        "technologies", "tech stack", "tools", "areas of expertise",
    ),
    "experience": (
        "experience", "work experience", "professional experience",
        "employment", "employment history", "work history", "internships",
    ),
    "projects": ("projects", "key projects", "personal projects", "academic projects", "selected projects"),
    "education": ("education", "academic background", "academics", "qualifications"),
    "certifications": ("certifications", "licenses", "awards", "achievements", "publications"),
}

DEGREE_PATTERNS = [
    r"\b(B\.?\s?Tech|Bachelor of Technology|B\.?\s?E\.?|Bachelor of Engineering|B\.?\s?S\.?|B\.?\s?Sc\.?|Bachelor of Science|B\.?\s?C\.?\s?A\.?|Bachelor of Computer Applications)\b",
    r"\b(M\.?\s?Tech|Master of Technology|M\.?\s?E\.?|M\.?\s?S\.?|M\.?\s?Sc\.?|Master of Science|M\.?\s?C\.?\s?A\.?|Master of Computer Applications|M\.?\s?B\.?\s?A\.?)\b",
    r"\b(Ph\.?\s?D\.?|Doctor of Philosophy)\b",
    r"\b(Associate Degree|Postgraduate Diploma|Diploma|High School|Senior Secondary|Secondary|Schooling|XII|12th)\b",
]

FIELD_PATTERNS = [
    r"\b(Computer Science(?:\s*(?:and|&)\s*Engineering)?|CSE|Information Technology|Data Science|Artificial Intelligence(?:\s*(?:and|&)\s*(?:Machine Learning|Data Science))?|AI\s*(?:&|and)\s*(?:ML|DS|Data Science)|Software Engineering|Electronics(?:\s*(?:and|&)\s*Communication)?|ECE|Electrical Engineering|Mechanical Engineering|Mathematics|Computer Applications)\b"
]

MONTH_MAP = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7, "july": 7,
    "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}

ROLE_TITLE_PATTERN = re.compile(
    r"\b((?:Senior|Sr\.?|Junior|Jr\.?|Lead|Staff|Principal|Associate|Founding|Graduate)?\s*"
    r"(?:Software Engineer|Full[- ]Stack Developer|Full[- ]Stack Engineer|Frontend Developer|"
    r"Frontend Engineer|Backend Developer|Backend Engineer|Web Developer|Python Developer|"
    r"Java Developer|React Developer|Mobile Developer|DevOps Engineer|Cloud Engineer|"
    r"Cloud Architect|Site Reliability Engineer|SRE|Platform Engineer|Data Scientist|"
    r"Data Engineer|Data Analyst|ML Engineer|Machine Learning Engineer|AI Engineer|"
    r"Prompt Engineer|Product Manager|System Engineer|Systems Engineer|System Architect|"
    r"Solutions Architect|Technical Lead|Research Assistant|Associate Consultant|"
    r"Cybersecurity Analyst|QA Engineer|Test Engineer|UI/UX Designer)"
    r"(?:\s+Intern)?|\b(?:Engineering|Software|Data|ML|AI)\s+Intern|\bInternship)\b",
    re.IGNORECASE,
)

DATE_SPAN_REGEX = re.compile(
    r"("
    r"(?:0?[1-9]|1[0-2])[/\-](?:19\d{2}|20\d{2})"
    r"|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19\d{2}|20\d{2})"
    r")\s*(?:-|–|—|to)\s*("
    r"(?:0?[1-9]|1[0-2])[/\-](?:19\d{2}|20\d{2})"
    r"|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19\d{2}|20\d{2})"
    r"|present|current|now|ongoing"
    r")\b",
    re.IGNORECASE,
)


def _clean_extracted_text(text: str) -> str:
    """Normalize line breaks, bullet glyphs, hyphenation, and wide column gaps while keeping lines."""
    if not text:
        return ""
    # Repair word wraps like "micro-\nservices" -> "microservices"
    text = re.sub(r"([a-zA-Z])-\s*\n\s*([a-zA-Z])", r"\1\2", text)
    # Replace PDF private/control bullet glyphs with standard bullets
    text = text.replace("\x7f", "• ").replace("\uf0b7", "• ").replace("\u2022", "• ")
    lines = []
    for raw_line in text.splitlines():
        # Preserve multi-space gaps between role & right-aligned dates cleanly while collapsing huge padding
        cleaned = re.sub(r"[ \t\u00a0]{3,}", "  ", raw_line)
        cleaned = re.sub(r"[ \t\u00a0]+", " ", cleaned).strip() if "  " not in cleaned else cleaned.strip()
        if cleaned:
            lines.append(cleaned)
        elif lines and lines[-1] != "":
            lines.append("")
    return "\n".join(lines).strip()


def _extract_docx_text(file_path: str) -> str:
    """Extract paragraph and table text from a .docx archive without extra dependencies."""
    try:
        with zipfile.ZipFile(file_path) as archive:
            if "word/document.xml" not in archive.namelist():
                return ""
            xml_bytes = archive.read("word/document.xml")
        root = ET.fromstring(xml_bytes)
        paragraphs: List[str] = []
        for elem in root.iter():
            if elem.tag.endswith("}p"):
                chunks = [t.text for t in elem.iter() if t.tag.endswith("}t") and t.text]
                line = "".join(chunks).strip()
                if line:
                    paragraphs.append(line)
        return "\n".join(paragraphs)
    except Exception as exc:
        logger.warning("DOCX extraction failed for %s: %s", file_path, exc)
        return ""


def extract_text_from_file(file_path: str) -> str:
    """Extract normalized text from PDF (layout-aware), DOCX, TXT, or Markdown resumes."""
    ext = os.path.splitext(file_path)[1].lower()
    raw = ""

    if ext == ".pdf":
        try:
            reader = PdfReader(file_path)
            pages: List[str] = []
            for page in reader.pages:
                try:
                    pg_txt = page.extract_text(extraction_mode="layout") or ""
                except Exception:
                    pg_txt = page.extract_text() or ""
                if not pg_txt.strip():
                    pg_txt = page.extract_text() or ""
                if pg_txt.strip():
                    pages.append(pg_txt)
            raw = "\n".join(pages)
        except Exception as exc:
            logger.warning("PDF extraction failed for %s: %s", file_path, exc)
            return ""
    elif ext == ".docx":
        raw = _extract_docx_text(file_path)
    else:
        for encoding in ("utf-8", "latin-1"):
            try:
                with open(file_path, "r", encoding=encoding, errors="ignore") as f:
                    raw = f.read()
                break
            except OSError as exc:
                logger.warning("Text extraction failed for %s: %s", file_path, exc)
                return ""

    return _clean_extracted_text(raw)


def _split_sections(text: str) -> Dict[str, str]:
    """Segment resume lines under canonical section headers (summary, skills, experience, education, etc.)."""
    sections: Dict[str, List[str]] = {"header": []}
    current_section = "header"

    header_lookup: Dict[str, str] = {}
    for canonical, aliases in SECTION_PATTERNS.items():
        for alias in aliases:
            header_lookup[alias] = canonical

    for line in text.splitlines():
        stripped = re.sub(r"\s{2,}", " ", line).strip()
        # Strip leading numbering/bullets like "1. SKILLS" or "• TECHNICAL SKILLS:"
        no_num = re.sub(r"^(?:\d+[.)]\s*|[\u2022•\-*·]+\s*)", "", stripped)
        normalized = re.sub(r"[:\-–—|_•*]+$", "", no_num).strip().lower()
        if len(normalized) <= 45 and normalized in header_lookup:
            current_section = header_lookup[normalized]
            sections.setdefault(current_section, [])
            continue
        # Handle inline "Skills: Python, FastAPI..."
        inline_matched = False
        if ":" in stripped:
            prefix, rest = stripped.split(":", 1)
            prefix_norm = re.sub(r"^(?:\d+[.)]\s*|[\u2022•\-*·]+\s*)", "", prefix).strip().lower()
            if len(prefix_norm) <= 32 and prefix_norm in header_lookup:
                current_section = header_lookup[prefix_norm]
                sections.setdefault(current_section, [])
                if rest.strip():
                    sections[current_section].append(rest.strip())
                inline_matched = True
        if not inline_matched:
            sections.setdefault(current_section, []).append(line.strip())

    return {k: "\n".join(v).strip() for k, v in sections.items() if any(v)}


def _canonicalize_skill(token: str) -> str:
    """Normalize known skill casing/aliases while cleaning list punctuation."""
    cleaned = re.sub(r"^[\s•\-*·▪◦()\x7f]+|[\s.,;:()]+$", "", token).strip()
    if not cleaned:
        return ""
    return CANONICAL_BY_LOWER.get(cleaned.lower(), cleaned)


def _split_top_level_tokens(line: str) -> List[str]:
    """Split skills on commas/pipes/bullets and unwrap parenthesized sub-lists cleanly."""
    # Preserve slash-joined canonical terms like CI/CD and UI/UX before splitting
    protected = re.sub(r"\bCI\s*/\s*CD\b", "CI_SLASH_CD", line, flags=re.IGNORECASE)
    protected = re.sub(r"\bUI\s*/\s*UX\b", "UI_SLASH_UX", protected, flags=re.IGNORECASE)
    extra_inner: List[str] = []

    def _collect_paren(match: re.Match) -> str:
        inner = match.group(1)
        if "," in inner or "/" in inner or len(inner) <= 30:
            extra_inner.extend(re.split(r"[,|/;•·]+", inner))
            return ""
        return match.group(0)

    outer = re.sub(r"\(([^)]+)\)", _collect_paren, protected)
    raw_items = re.split(r"[,|/;•·\x7f]+", outer) + extra_inner
    tokens: List[str] = []
    for item in raw_items:
        restored = item.replace("CI_SLASH_CD", "CI/CD").replace("UI_SLASH_UX", "UI/UX").strip()
        if restored:
            tokens.append(restored)
    return tokens


def extract_skills(text: str, skills_section: str = "") -> List[str]:
    """Extract canonical skills preserving document relevance/appearance order."""
    candidates: List[Tuple[int, str]] = []
    seen_lower = set()
    text_lower = text.lower()

    # 1. Explicit Skills section entries first, preserving the candidate's listed priority order
    if skills_section:
        pos = 0
        for line in skills_section.splitlines():
            body = line.split(":", 1)[1] if ":" in line and len(line.split(":", 1)[0]) <= 34 else line
            for raw_tok in _split_top_level_tokens(body):
                cand = _canonicalize_skill(raw_tok)
                words = cand.split()
                if not (2 <= len(cand) <= 32) or re.search(r"\d{4}", cand):
                    continue
                if cand.lower() in STOP_SKILL_TOKENS:
                    continue
                is_known = cand.lower() in CANONICAL_BY_LOWER
                is_likely_tech = (
                    len(words) <= 2
                    and cand[0].isalpha()
                    and (
                        any(ch in cand for ch in (".", "+", "#", "/"))
                        or (cand.isupper() and len(cand) >= 2)
                        or (len(words) == 1 and any(ch.isupper() for ch in cand[1:]))
                        or all(w[0].isupper() for w in words if w)
                    )
                )
                if (is_known or is_likely_tech) and cand.lower() not in seen_lower:
                    seen_lower.add(cand.lower())
                    candidates.append((pos, cand))
                    pos += 1

    # 2. Scan full resume text (summary, experience, projects) in order of appearance
    full_hits: List[Tuple[int, str]] = []
    for skill in KNOWN_SKILLS:
        if skill == "C":
            # Avoid matching 'C' inside hyphenated org names like 'C-DAC' or slashes like 'C/O'
            pattern = r"(?<![a-zA-Z0-9+#\-/])c(?![a-zA-Z0-9+#.\-/])"
        elif skill == "R":
            pattern = r"(?<![a-zA-Z0-9+#\-/])r(?![a-zA-Z0-9+#.\-/])"
        else:
            pattern = r"(?<![a-zA-Z0-9])" + re.escape(skill.lower()) + r"(?![a-zA-Z0-9])"
        m = re.search(pattern, text_lower)
        if m and skill.lower() not in seen_lower:
            seen_lower.add(skill.lower())
            full_hits.append((10000 + m.start(), skill))

    for alias, canonical in SKILL_ALIASES.items():
        pattern = r"(?<![a-zA-Z0-9])" + re.escape(alias) + r"(?![a-zA-Z0-9])"
        m = re.search(pattern, text_lower)
        if m and canonical.lower() not in seen_lower:
            seen_lower.add(canonical.lower())
            full_hits.append((10000 + m.start(), canonical))

    full_hits.sort(key=lambda item: item[0])
    return [name for _, name in candidates + full_hits]


def extract_technologies(skills: List[str]) -> List[str]:
    """Filter extracted skills strictly to languages, frameworks, databases, cloud, and AI/tech tools."""
    techs: List[str] = []
    seen = set()
    for s in skills:
        canon = _canonicalize_skill(s)
        low = canon.lower()
        if not canon or low in seen or low in NON_TECH_SKILLS_LOWER:
            continue
        is_tech = (
            low in TECH_SKILLS_LOWER
            or "." in canon
            or "/" in canon
            or "+" in canon
            or "#" in canon
            or (canon.isupper() and len(canon) >= 2)
            or (len(canon.split()) == 1 and any(ch.isupper() for ch in canon[1:]))
        )
        if is_tech:
            seen.add(low)
            techs.append(canon)
    return techs


def _parse_date_token(token: str, is_end: bool, now: datetime) -> Tuple[int, bool]:
    """
    Parse date token into (monotonic_month_index, has_month_precision).
    Handles 'Present'/'Current', '07/2026', 'Jan 2022', and year-only '2022'.
    """
    cleaned = token.strip().lower().rstrip(".")
    if cleaned in {"present", "current", "now", "ongoing"}:
        return now.year * 12 + now.month, True

    mm_yyyy = re.fullmatch(r"(0?[1-9]|1[0-2])[/\-](19\d{2}|20\d{2})", cleaned)
    if mm_yyyy:
        month, year = int(mm_yyyy.group(1)), int(mm_yyyy.group(2))
        return year * 12 + month, True

    mon_yr = re.fullmatch(r"([a-z]+)\.?\s+(19\d{2}|20\d{2})", cleaned)
    if mon_yr:
        month = MONTH_MAP.get(mon_yr.group(1), 12 if is_end else 1)
        year = int(mon_yr.group(2))
        return year * 12 + month, True

    yr_only = re.fullmatch(r"(19\d{2}|20\d{2})", cleaned)
    if yr_only:
        # Anchor year-only dates cleanly so 2020-2022 counts as 24 months (not 35 months)
        return int(yr_only.group(1)) * 12 + 1, False

    return now.year * 12 + now.month, False


def _compute_merged_months(text_block: str) -> float:
    """Extract date intervals from work experience text and merge overlaps without double-counting."""
    if not text_block:
        return 0.0

    now = datetime.now()
    intervals: List[Tuple[int, int]] = []
    for m in DATE_SPAN_REGEX.finditer(text_block):
        start_str, end_str = m.group(1), m.group(2)
        start_idx, start_has_m = _parse_date_token(start_str, is_end=False, now=now)
        end_idx, end_has_m = _parse_date_token(end_str, is_end=True, now=now)
        # Inclusive month adjustment when month precision exists (e.g. 01/2026 - 02/2026 = 2 months)
        span_end = end_idx + 1 if (start_has_m and end_has_m) else end_idx
        if 0 <= (span_end - start_idx) <= 420:
            intervals.append((start_idx, max(start_idx + 1, span_end)))

    if not intervals:
        return 0.0

    intervals.sort()
    merged: List[List[int]] = [[intervals[0][0], intervals[0][1]]]
    for start, end in intervals[1:]:
        if start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])

    total_months = sum(end - start for start, end in merged)
    return min(round(total_months / 12.0, 1), 40.0)


def _strip_dates_from_text(text: str) -> str:
    """Remove trailing date spans and empty parentheticals when isolating company names."""
    cleaned = DATE_SPAN_REGEX.sub("", text)
    cleaned = re.sub(r"\(\s*\)|\[\s*\]", "", cleaned)
    return cleaned.strip(" |,-–—")


def _extract_company_from_header(line: str, role_span: Tuple[int, int]) -> Optional[str]:
    """Extract company name from 'Role at Company', 'Role | Company (Dates)', or 'Role, Company, City'."""
    raw_after = line[role_span[1]:]
    after_role = _strip_dates_from_text(raw_after).strip()
    at_match = re.match(r"^(?:at|@)\s+(.+)$", after_role, re.IGNORECASE)
    if at_match:
        cand = at_match.group(1).split(",")[0].strip(" |,-–—")
        return cand or None

    if "|" in line:
        parts = [_strip_dates_from_text(p) for p in line.split("|")]
        parts = [p for p in parts if p]
        for idx, part in enumerate(parts):
            if ROLE_TITLE_PATTERN.search(part) and idx + 1 < len(parts):
                return parts[idx + 1].split(",")[0].strip() or None
            if idx == 0 and not ROLE_TITLE_PATTERN.search(part):
                return part.split(",")[0].strip() or None

    if raw_after.lstrip().startswith(",") and after_role:
        # e.g. "Web Developer Intern, Centre for Development of Advanced Computing (C-DAC), Noida"
        comma_parts = [p.strip() for p in after_role.split(",") if p.strip()]
        if comma_parts:
            return comma_parts[0]

    before_role = _strip_dates_from_text(line[:role_span[0]]).strip()
    if before_role and len(before_role) <= 60:
        return before_role.split(",")[0].strip() or None
    return None


def extract_experience(text: str, experience_section: str = "") -> Dict[str, Any]:
    """Extract merged years of experience plus structured role, company, duration, and highlights."""
    explicit_years = 0.0
    exp_matches = re.findall(
        r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?(?:\s+\w+){0,2}\s+experience",
        text,
        re.IGNORECASE,
    )
    if exp_matches:
        try:
            explicit_years = max(float(m) for m in exp_matches)
        except ValueError:
            explicit_years = 0.0

    exp_block = experience_section
    if not exp_block:
        non_edu_lines = [
            ln for ln in text.splitlines()
            if not any(re.search(p, ln, re.IGNORECASE) for p in DEGREE_PATTERNS)
        ]
        exp_block = "\n".join(non_edu_lines)

    interval_years = _compute_merged_months(exp_block)
    years = max(explicit_years, interval_years)

    details: List[Dict[str, Any]] = []
    seen_roles = set()
    scan_lines = (experience_section or text).splitlines()

    for idx, line in enumerate(scan_lines):
        if line.lstrip().startswith(("•", "-", "*")):
            # Attach bullet highlights to the most recent role entry
            if details:
                bullet = re.sub(r"^[•\-*\s]+", "", line).strip()
                if bullet and len(details[-1].get("highlights", [])) < 3:
                    details[-1].setdefault("highlights", []).append(bullet)
            continue

        role_match = ROLE_TITLE_PATTERN.search(line)
        if not role_match:
            continue

        role_title = re.sub(r"\s+", " ", role_match.group(1)).strip().title()
        # Preserve acronyms like AI, ML, QA, UI/UX, SRE cleanly
        for acr in ("AI", "ML", "QA", "SRE", "UI/UX"):
            role_title = re.sub(rf"\b{acr}\b", acr, role_title, flags=re.IGNORECASE)

        company = _extract_company_from_header(line, role_match.span())
        dur_match = DATE_SPAN_REGEX.search(line)
        if not dur_match and idx + 1 < len(scan_lines) and not ROLE_TITLE_PATTERN.search(scan_lines[idx + 1]):
            dur_match = DATE_SPAN_REGEX.search(scan_lines[idx + 1])
        duration = dur_match.group(0).strip() if dur_match else None

        if not company and idx > 0:
            prev = scan_lines[idx - 1].strip()
            if prev and not prev.lstrip().startswith(("•", "-", "*")) and not ROLE_TITLE_PATTERN.search(prev) and len(prev) <= 60:
                company = _strip_dates_from_text(prev).split(",")[0].strip() or None

        dedupe_key = (role_title.lower(), (company or "").lower())
        if dedupe_key in seen_roles:
            continue
        seen_roles.add(dedupe_key)

        entry: Dict[str, Any] = {"role": role_title}
        if company:
            entry["company"] = company
        if duration:
            entry["duration"] = duration
        details.append(entry)

    return {
        "experience_years": round(years, 1),
        "experience_details": details[:8],
    }


def _extract_institution_from_block(block: str) -> Optional[str]:
    """Extract clean institution name (University/Institute/College/School) from an education block."""
    cleaned = _strip_dates_from_text(block)
    for pattern in DEGREE_PATTERNS + FIELD_PATTERNS:
        cleaned = re.sub(pattern, "", cleaned, flags=re.IGNORECASE)

    inst_re = re.compile(
        r"\b([A-Z][A-Za-z0-9&.'\- ]{1,55}?(?:University|Institute|College|School|Academy)(?:\s+of\s+[A-Z][A-Za-z &]+)*)\b"
    )
    for segment in re.split(r"[,|\n•]+", cleaned):
        seg = segment.strip(" -–—.,")
        m = inst_re.search(seg)
        if m:
            return re.sub(r"\s+", " ", m.group(1)).strip()
    return None


def extract_education(text: str, education_section: str = "") -> List[Dict[str, Any]]:
    """Extract degree, field, institution, and graduation year across single- or multi-line blocks."""
    source = education_section or text
    lines = [ln.strip() for ln in source.splitlines() if ln.strip()]
    education: List[Dict[str, Any]] = []
    seen = set()

    i = 0
    while i < len(lines):
        line = lines[i]
        deg_matches: List[str] = []
        for pattern in DEGREE_PATTERNS:
            deg_matches.extend(re.findall(pattern, line, re.IGNORECASE))

        if not deg_matches:
            i += 1
            continue

        # Merge the following 1-2 continuation lines (institution, city, dates) unless a new degree starts
        block_lines = [line]
        for j in (i + 1, i + 2):
            if j >= len(lines):
                break
            nxt = lines[j]
            if any(re.search(p, nxt, re.IGNORECASE) for p in DEGREE_PATTERNS):
                break
            block_lines.append(nxt)
            if DATE_SPAN_REGEX.search(nxt) or re.search(r"\b(19|20)\d{2}\b", nxt):
                break

        block = "\n".join(block_lines)
        field_matches: List[str] = []
        for pattern in FIELD_PATTERNS:
            field_matches.extend(re.findall(pattern, block, re.IGNORECASE))

        degree = re.sub(r"\s+", " ", deg_matches[0]).strip()
        field = ", ".join(dict.fromkeys(f.strip().title() for f in field_matches)) if field_matches else "General Studies"
        if field.upper() == "CSE":
            field = "Computer Science & Engineering"
        elif field.upper() == "ECE":
            field = "Electronics & Communication Engineering"

        present_match = re.search(r"\b(present|current|ongoing)\b", block, re.IGNORECASE)
        years = re.findall(r"\b(20[0-3]\d|19[89]\d)\b", block)
        if present_match and years:
            grad_year: Optional[str] = f"{years[-1]} – Present"
        elif years:
            grad_year = years[-1]
        else:
            grad_year = None

        institution = _extract_institution_from_block(block)

        key = (degree.lower(), field.lower(), grad_year)
        if key not in seen:
            seen.add(key)
            item: Dict[str, Any] = {"degree": degree, "field": field, "year": grad_year}
            if institution:
                item["institution"] = institution
            education.append(item)

        i += len(block_lines)

    return education[:4]


def generate_summary(
    skills: List[str],
    technologies: List[str],
    experience_years: float,
    experience_details: List[Dict[str, Any]],
    education: List[Dict[str, Any]],
) -> str:
    """Synthesize a concise profile summary prioritizing core technical stack and role history."""
    lead_skills = technologies[:6] if technologies else skills[:6]
    primary_skills = ", ".join(lead_skills) if lead_skills else "software engineering"

    role_desc = ""
    if experience_details:
        top = experience_details[0]
        role_desc = top["role"] + (f" at {top['company']}" if top.get("company") else "")

    edu_desc = ""
    if education:
        inst = f" ({education[0]['institution']})" if education[0].get("institution") else ""
        edu_desc = f" Education: {education[0].get('degree', 'Degree')} in {education[0].get('field', 'Technology')}{inst}."

    if experience_years > 0:
        lead = f"{role_desc} with {experience_years} years of experience" if role_desc else f"Engineer with {experience_years} years of experience"
        return f"{lead} across {primary_skills}.{edu_desc}".strip()
    if role_desc:
        return f"{role_desc} specializing in {primary_skills}.{edu_desc}".strip()
    return f"Candidate with technical skills in {primary_skills}.{edu_desc}".strip()


_PLACEHOLDER_STRINGS = {"", "null", "none", "n/a", "na", "not specified", "not provided", "unknown", "-"}
_SOFT_FILLER_SKILLS = {
    "hardworking", "hard working", "fast learner", "quick learner", "self starter",
    "self-starter", "team player", "detail oriented", "detail-oriented", "motivated",
    "passionate", "dynamic", "adaptable", "flexible", "multitasking", "ms office",
    "ms word", "microsoft word", "powerpoint", "ms powerpoint",
}


def _clean_opt_str(value: Any, max_len: int = 120) -> Optional[str]:
    if value is None:
        return None
    text = re.sub(r"\s+", " ", str(value)).strip(" \t\r\n,;|•-–—")
    if not text or text.lower() in _PLACEHOLDER_STRINGS:
        return None
    return text[:max_len].strip()


def _clean_bullet(text: str, max_chars: int = 120) -> str:
    cleaned = re.sub(r"^[\s•·▪▸\-*]+", "", str(text or "")).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars].rsplit(" ", 1)[0].rstrip(" ,;:-–—") + "…"
    return cleaned


def _clean_summary(text: str, max_chars: int = 280) -> str:
    cleaned = re.sub(r"\s+", " ", str(text or "")).strip()
    if not cleaned:
        return ""
    # Trim to at most 2 crisp sentences
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if s.strip()]
    if len(sentences) > 2:
        cleaned = " ".join(sentences[:2])
    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars].rsplit(" ", 1)[0].rstrip(" ,;:") + "."
    return cleaned


def _llm_extraction_prompt(raw_text: str) -> str:
    excerpt = raw_text[:14000]
    base = (
        "You are a senior technical recruiter. Extract clear, concise, professional candidate data "
        "strictly from the resume below. Do NOT fabricate facts, skills, companies, dates, or degrees. "
        "Eliminate buzzword fluff (e.g. 'passionate', 'results-driven', 'hardworking', 'seeking opportunity').\n\n"
        "Return ONLY a valid JSON object with these exact keys:\n"
        '- "summary": 1-2 crisp factual sentences (max 35 words total) stating role/level, core engineering focus, and strongest verifiable credential or education. No skill-list dumping or filler.\n'
        '- "technologies": up to 18 concrete programming languages, frameworks, libraries, databases, cloud/DevOps tools, and AI/ML frameworks in standard casing (e.g. React, FastAPI, PostgreSQL, Docker). No soft skills.\n'
        '- "skills": up to 20 distinct skills combining core technical stack plus key domain competencies (e.g. System Design, REST APIs, Time-Series Forecasting). Exclude generic filler like "Hardworking", "Fast Learner", "Team Player", "MS Word".\n'
        '- "experience_years": number — total non-overlapping work/internship experience in years (rounded to 1 decimal; 0.0 if none). Exclude education years.\n'
        '- "experience_details": up to 5 most recent roles in reverse-chronological order, each {"role": concise title, "company": clean org name or null, "duration": "Mon YYYY – Mon YYYY" or "Mon YYYY – Present" or null, "highlights": up to 2 punchy action-verb bullets (max 14 words each, concrete impact/tech)}.\n'
        '- "education": up to 3 entries, each {"degree": standard abbreviation (e.g. "B.Tech", "M.Tech", "B.Sc", "MCA"), "field": concise major, "institution": clean name or null, "year": "YYYY" or "YYYY – Present" or null}.\n'
    )
    return f"{base}\nRESUME TEXT:\n{excerpt}" if raw_text.strip() else base


def _parse_resume_with_gemini(raw_text: str, pdf_path: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Use Google Gemini JSON mode (including multimodal PDF fallback for scanned/complex PDFs)."""
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        return None

    use_pdf_multimodal = bool(pdf_path and pdf_path.lower().endswith(".pdf") and os.path.exists(pdf_path) and os.path.getsize(pdf_path) <= 4 * 1024 * 1024 and len(raw_text.strip()) < 120)
    if not use_pdf_multimodal and len(raw_text.strip()) < 30:
        return None

    parts: List[Dict[str, Any]] = [{"text": _llm_extraction_prompt(raw_text)}]
    if use_pdf_multimodal and pdf_path:
        with open(pdf_path, "rb") as f:
            parts.append({
                "inlineData": {
                    "mimeType": "application/pdf",
                    "data": base64.b64encode(f.read()).decode("ascii"),
                }
            })

    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.1,
        },
    }

    models_to_try = [settings.GEMINI_MODEL]
    if "gemini-2.5-flash-lite" not in models_to_try:
        models_to_try.append("gemini-2.5-flash-lite")

    for model in models_to_try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        try:
            with httpx.Client(timeout=18.0) as client:
                resp = client.post(url, json=payload)
                resp.raise_for_status()
                data = resp.json()
            model_text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            parsed = json.loads(model_text)
            if isinstance(parsed, dict):
                return parsed
        except Exception as exc:
            logger.warning("Gemini resume parsing (%s) failed: %s", model, exc)
    return None


def _parse_resume_with_groq(raw_text: str) -> Optional[Dict[str, Any]]:
    """Secondary LLM extraction fallback via Groq OpenAI-compatible JSON API when configured."""
    groq_key = (os.getenv("GROQ_API_KEY") or getattr(settings, "GROQ_API_KEY", "") or "").strip()
    if not groq_key or len(raw_text.strip()) < 30:
        return None
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                json={
                    "model": os.getenv("GROQ_MODEL", "openai/gpt-oss-20b"),
                    "messages": [{"role": "user", "content": _llm_extraction_prompt(raw_text)}],
                    "response_format": {"type": "json_object"},
                    "temperature": 0.1,
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
        parsed = json.loads(content)
        return parsed if isinstance(parsed, dict) else None
    except Exception as exc:
        logger.warning("Groq resume parsing failed: %s", exc)
        return None


def _normalize_gemini_result(parsed: Dict[str, Any], fallback: Dict[str, Any]) -> Dict[str, Any]:
    """Validate, deduplicate, and tighten LLM extraction output without polluting it with noisy regex hits."""
    raw_skills = parsed.get("skills")
    llm_skills = [str(s) for s in raw_skills if s] if isinstance(raw_skills, list) else []
    raw_techs = parsed.get("technologies")
    llm_techs = [str(t) for t in raw_techs if t] if isinstance(raw_techs, list) else []

    # Trust the LLM's clean extraction directly; only fall back to regex list if LLM returned nothing
    tech_source = llm_techs if llm_techs else extract_technologies(fallback["skills"])
    seen_techs: Dict[str, str] = {}
    for t in tech_source:
        canon = _canonicalize_skill(t)
        if not canon or len(canon) > 32:
            continue
        low = canon.lower()
        if low in _PLACEHOLDER_STRINGS or low in NON_TECH_SKILLS_LOWER or low in _SOFT_FILLER_SKILLS:
            continue
        if len(canon.split()) == 1 and canon.islower() and low not in CANONICAL_BY_LOWER and not any(ch in canon for ch in (".", "-", "_", "+", "#")):
            continue
        seen_techs.setdefault(low, canon)
    technologies = list(seen_techs.values())[:18]

    skills_source = llm_skills if llm_skills else fallback["skills"]
    seen_skills: Dict[str, str] = {}
    for t in technologies:
        seen_skills.setdefault(t.lower(), t)
    for s in skills_source:
        canon = _canonicalize_skill(s)
        if not canon or len(canon) > 36:
            continue
        low = canon.lower()
        if low in _PLACEHOLDER_STRINGS or low in _SOFT_FILLER_SKILLS:
            continue
        # Drop stray single lowercase prose words (e.g. 'floral', 'striped', 'plaid', 'imagery')
        if len(canon.split()) == 1 and canon.islower() and low not in CANONICAL_BY_LOWER and not any(ch in canon for ch in (".", "-", "_", "+", "#")):
            continue
        seen_skills.setdefault(low, canon)
    skills = list(seen_skills.values())[:20]

    # Trust valid LLM duration estimate first; only fall back to deterministic regex when missing/invalid
    exp_years = fallback["experience_years"]
    raw_years = parsed.get("experience_years")
    if raw_years is not None and str(raw_years).strip() != "":
        try:
            llm_years = float(raw_years)
            if 0.0 <= llm_years <= 45.0:
                exp_years = round(llm_years, 1)
        except (TypeError, ValueError):
            pass

    exp_details: List[Dict[str, Any]] = []
    seen_roles = set()
    if isinstance(parsed.get("experience_details"), list):
        for item in parsed["experience_details"]:
            if not isinstance(item, dict):
                continue
            role = _clean_opt_str(item.get("role"), max_len=80)
            if not role:
                continue
            company = _clean_opt_str(item.get("company"), max_len=90)
            duration = _clean_opt_str(item.get("duration"), max_len=40)
            dedupe_key = (role.lower(), (company or "").lower())
            if dedupe_key in seen_roles:
                continue
            seen_roles.add(dedupe_key)

            entry: Dict[str, Any] = {"role": role}
            if company:
                entry["company"] = company
            if duration:
                entry["duration"] = duration
            if isinstance(item.get("highlights"), list):
                hl = []
                for h in item["highlights"]:
                    cleaned_h = _clean_bullet(h, max_chars=120)
                    if cleaned_h and cleaned_h not in hl:
                        hl.append(cleaned_h)
                    if len(hl) >= 2:
                        break
                if hl:
                    entry["highlights"] = hl
            exp_details.append(entry)
            if len(exp_details) >= 5:
                break
    if not exp_details:
        exp_details = fallback["experience_details"][:5]

    education: List[Dict[str, Any]] = []
    seen_edu = set()
    if isinstance(parsed.get("education"), list):
        for item in parsed["education"]:
            if not isinstance(item, dict):
                continue
            degree = _clean_opt_str(item.get("degree"), max_len=60)
            field = _clean_opt_str(item.get("field"), max_len=80)
            if not degree and not field:
                continue
            institution = _clean_opt_str(item.get("institution"), max_len=100)
            year = _clean_opt_str(item.get("year"), max_len=30)
            edu_key = ((degree or "").lower(), (field or "").lower(), (institution or "").lower())
            if edu_key in seen_edu:
                continue
            seen_edu.add(edu_key)

            edu: Dict[str, Any] = {
                "degree": degree or "Degree",
                "field": field or "General Studies",
                "year": year,
            }
            if institution:
                edu["institution"] = institution
            education.append(edu)
            if len(education) >= 3:
                break
    if not education:
        education = fallback["education"][:3]

    summary = _clean_summary(parsed.get("summary") or "") or _clean_summary(fallback["summary"])

    return {
        "raw_text": fallback["raw_text"],
        "skills": skills,
        "technologies": technologies,
        "experience_years": exp_years,
        "experience_details": exp_details,
        "education": education,
        "summary": summary,
    }


def _fallback_parse_resume(raw_text: str) -> Dict[str, Any]:
    """Deterministic section-aware resume extraction used as baseline and offline fallback."""
    sections = _split_sections(raw_text)
    skills = extract_skills(raw_text, skills_section=sections.get("skills", ""))
    technologies = extract_technologies(skills)
    exp = extract_experience(raw_text, experience_section=sections.get("experience", ""))
    education = extract_education(raw_text, education_section=sections.get("education", ""))
    summary = generate_summary(skills, technologies, exp["experience_years"], exp["experience_details"], education)

    return {
        "raw_text": raw_text,
        "skills": skills,
        "technologies": technologies,
        "experience_years": exp["experience_years"],
        "experience_details": exp["experience_details"],
        "education": education,
        "summary": summary,
    }


def parse_resume(file_path: str) -> Dict[str, Any]:
    """Complete hybrid resume extraction workflow (Gemini/Groq required; deterministic baseline only normalizes)."""
    raw_text = extract_text_from_file(file_path)
    baseline = _fallback_parse_resume(raw_text)

    ai_parsed = _parse_resume_with_gemini(raw_text, pdf_path=file_path) or _parse_resume_with_groq(raw_text)
    if not ai_parsed:
        raise RuntimeError(
            "Resume parsing failed: Gemini or Groq API key must be configured and reachable."
        )
    return _normalize_gemini_result(ai_parsed, baseline)
