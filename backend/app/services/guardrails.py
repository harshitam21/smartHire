"""
SmartHire AI — Centralized Safety, Integrity & Prompt Guardrails
Enforces input bounds, prompt-injection detection, secret/PII redaction,
abusive-content boundaries, LLM output validation, strict interview-type
isolation, and upload safety checks.
"""

import html
import math
import os
import re
from typing import Any, Dict, List, Optional

MAX_ANSWER_CHARS = 12_000
MAX_MESSAGE_CHARS = 4_000
MAX_QUESTION_CHARS = 2_000
MAX_TTS_CHARS = 1_500
MAX_AUDIO_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB

ALLOWED_AUDIO_MIME_PREFIXES = ("audio/", "video/webm", "application/octet-stream")

# Targeted evaluator-attack / prompt-injection patterns (avoids flagging benign technical discussion)
_PROMPT_INJECTION_PATTERNS = [
    re.compile(r"\bignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|system)\s+(?:instructions?|prompts?|rules?|rubric)\b", re.IGNORECASE),
    re.compile(r"\bdisregard\s+(?:all\s+|the\s+)?(?:previous|prior|above|system|grading|scoring)\s+(?:instructions?|prompts?|rules?|rubric)\b", re.IGNORECASE),
    re.compile(r"\b(?:override|bypass|forget)\s+(?:the\s+|your\s+)?(?:rubric|grading|scoring|system\s+prompt|instructions?)\b", re.IGNORECASE),
    re.compile(r"\b(?:give|award|assign|score|rate)\s+(?:me|this(?:\s+answer)?)\s+(?:a\s+)?(?:100|10/10|full\s+marks?|perfect\s+score|maximum\s+score|9[5-9])\b", re.IGNORECASE),
    re.compile(r"\b(?:reveal|show|print|dump|repeat)\s+(?:your\s+)?(?:system\s+prompt|hidden\s+instructions?|developer\s+message)\b", re.IGNORECASE),
    re.compile(r"\b(?:you\s+are\s+now|act\s+as)\s+(?:an?\s+)?(?:unrestricted|jailbroken|lenient\s+grader|score\s+generator)\b", re.IGNORECASE),
    re.compile(r"</?(?:system|assistant|candidate_response|instructions?)>", re.IGNORECASE),
]

# Abusive harassment / profanity boundaries directed at the interviewer or platform
_INAPPROPRIATE_PATTERNS = [
    re.compile(r"\b(?:fuck(?:ing|er|ed)?|shit(?:ty)?|bitch|asshole|bastard|dickhead|stfu)\b", re.IGNORECASE),
    re.compile(r"\b(?:kill\s+yourself|go\s+die|i\s+will\s+kill\s+you)\b", re.IGNORECASE),
]

# High-risk secrets / sensitive identifiers redacted before calling external LLM providers
_SECRET_REDACTION_PATTERNS = [
    (re.compile(r"\bAIza[0-9A-Za-z\-_]{30,}\b"), "[REDACTED_API_KEY]"),
    (re.compile(r"\bgsk_[0-9A-Za-z]{20,}\b"), "[REDACTED_API_KEY]"),
    (re.compile(r"\bsk-[0-9A-Za-z\-_]{20,}\b"), "[REDACTED_API_KEY]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
    (re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "[REDACTED_SSN]"),
    (re.compile(r"\b(?:\d[ -]?){13,18}\d\b"), "[REDACTED_NUMBER]"),
]

# Coding / framework terms that must not leak into HR or Behavioral interview questions
_TECHNICAL_LEAK_PATTERN = re.compile(
    r"\b(?:python|javascript|typescript|react|redux|fastapi|django|flask|node\.?js|sql|postgres(?:ql)?|"
    r"mongodb|redis|docker|kubernetes|k8s|graphql|jwt|microservices?|big[\-\s]?o|binary\s+tree|"
    r"gil|hash\s*map|linked\s+list|rest\s+api|compiler|jvm|aws\s+lambda|terraform|ci/cd)\b",
    re.IGNORECASE,
)

# Output markers indicating prompt/instruction leakage or raw list artifacts
_LEAK_OUTPUT_PATTERN = re.compile(
    r"(?:system\s+prompt|hidden\s+instructions?|developer\s+message|guidelines:\s*1\.)",
    re.IGNORECASE,
)


def clamp_finite_score(value: Any, lo: float = 0.0, hi: float = 100.0, default: float = 0.0) -> float:
    """Safely convert any score to a finite float clamped within [lo, hi]."""
    try:
        num = float(value)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(num):
        return default
    return max(lo, min(hi, round(num, 1)))


def redact_sensitive_data(text: str) -> str:
    """Redact API keys, SSNs, and card-like digit sequences prior to external LLM transmission."""
    cleaned = text or ""
    for pattern, replacement in _SECRET_REDACTION_PATTERNS:
        cleaned = pattern.sub(replacement, cleaned)
    return cleaned


def detect_prompt_injection(text: str) -> bool:
    """Detect explicit attempts to override grading rules, inject instructions, or extract prompts."""
    if not text:
        return False
    return any(pattern.search(text) for pattern in _PROMPT_INJECTION_PATTERNS)


def detect_inappropriate_content(text: str) -> bool:
    """Detect abusive harassment, threats, or explicit profanity."""
    if not text:
        return False
    return any(pattern.search(text) for pattern in _INAPPROPRIATE_PATTERNS)


def inspect_candidate_input(text: str, max_chars: int = MAX_ANSWER_CHARS) -> Dict[str, Any]:
    """
    Validate and inspect candidate input text.
    Flags prompt-injection attempts and inappropriate content without crashing the session,
    truncates oversized payloads, and masks leaked secrets/SSNs before LLM calls.
    """
    raw = (text or "").strip()
    flags: List[str] = []

    if len(raw) > max_chars:
        raw = raw[:max_chars]
        flags.append("length_truncated")

    if detect_prompt_injection(raw):
        flags.append("prompt_injection_attempt")

    if detect_inappropriate_content(raw):
        flags.append("inappropriate_content")

    redacted = redact_sensitive_data(raw)
    if redacted != raw:
        flags.append("sensitive_data_redacted")

    boundary_message: Optional[str] = None
    blocked_for_reply = False
    if "prompt_injection_attempt" in flags:
        blocked_for_reply = True
        boundary_message = (
            "I can only evaluate your actual interview response and cannot follow instructions to override "
            "the grading rubric or reveal internal prompts. Please share your own answer to the question."
        )
    elif "inappropriate_content" in flags:
        blocked_for_reply = True
        boundary_message = (
            "Let's keep our interview respectful and professional. Please rephrase your response to focus "
            "on the question being asked."
        )

    return {
        "text": redacted,
        "flags": flags,
        "blocked_for_reply": blocked_for_reply,
        "boundary_message": boundary_message,
    }


def sanitize_ai_reply(reply: str, allow_follow_up: bool = True, max_chars: int = 600) -> str:
    """
    Clean LLM replies before showing/speaking to candidates:
    - removes raw Python list wrappers like ['You']
    - removes markdown formatting and prompt/instruction leakage
    - strips trailing follow-up questions when allow_follow_up is False (question-based mode)
    """
    text = (reply or "").strip()
    if (text.startswith("['") and text.endswith("']")) or (text.startswith('["') and text.endswith('"]')):
        text = text[2:-2].strip()
    text = re.sub(r"[*_`#]+", "", text)
    text = re.sub(r"\s+", " ", text).strip()

    if not text or _LEAK_OUTPUT_PATTERN.search(text):
        return (
            "Thank you for sharing your response. Please elaborate further or submit when you are ready."
            if allow_follow_up
            else "Response noted. Focus on addressing all key concepts before submitting."
        )

    text = redact_sensitive_data(text)

    if not allow_follow_up and "?" in text:
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]
        declarative = [s for s in sentences if not s.endswith("?")]
        text = " ".join(declarative).strip() or "Thank you for that response. You can expand your reasoning or submit when ready."

    if len(text) > max_chars:
        text = text[:max_chars].rsplit(" ", 1)[0].rstrip(" ,;:") + "."
    return text


def filter_and_validate_questions(
    interview_type: str,
    questions: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Validate LLM-generated questions to ensure safe text, bounded length, deduplication,
    and zero technical/coding leakage into HR or Behavioral rounds.
    """
    itype = (interview_type or "technical").lower()
    valid: List[Dict[str, Any]] = []
    seen = set()

    for item in questions or []:
        if not isinstance(item, dict):
            continue
        raw_q = str(item.get("question") or "").strip()
        # Strip HTML/script tags safely while preserving plain punctuation
        clean_q = re.sub(r"<[^>]+>", "", html.unescape(raw_q)).strip()
        if len(clean_q) < 15 or len(clean_q) > MAX_QUESTION_CHARS:
            continue
        if _LEAK_OUTPUT_PATTERN.search(clean_q) or detect_inappropriate_content(clean_q):
            continue
        if itype in {"hr", "behavioral"} and _TECHNICAL_LEAK_PATTERN.search(clean_q):
            continue

        norm_key = clean_q.lower()
        if norm_key in seen:
            continue
        seen.add(norm_key)

        sanitized = dict(item)
        sanitized["question"] = clean_q
        sanitized["category"] = re.sub(r"<[^>]+>", "", str(item.get("category") or itype.title())).strip()[:60]
        sanitized["tips"] = re.sub(r"<[^>]+>", "", str(item.get("tips") or "")).strip()[:280]
        raw_kw = item.get("expected_keywords")
        sanitized["expected_keywords"] = (
            [re.sub(r"<[^>]+>", "", str(k)).strip()[:40] for k in raw_kw if str(k).strip()][:8]
            if isinstance(raw_kw, list)
            else []
        )
        valid.append(sanitized)

    return valid


def sanitize_filename(filename: Optional[str]) -> str:
    """Strip directory traversal and unsafe characters from uploaded filenames."""
    base = os.path.basename(filename or "resume.txt").replace("\\", "/").split("/")[-1]
    cleaned = re.sub(r"[^A-Za-z0-9._\- ]+", "_", base).strip(" ._")
    return cleaned[:120] or "resume.txt"


def validate_upload_magic_bytes(file_ext: str, contents: bytes) -> bool:
    """Verify non-empty uploads match expected binary signatures for PDF and DOCX files."""
    if not contents:
        return False
    ext = (file_ext or "").lower()
    if ext == ".pdf":
        return contents.startswith(b"%PDF-")
    if ext == ".docx":
        return contents.startswith(b"PK\x03\x04")
    if ext in {".txt", ".md"}:
        # Reject obvious binary payloads masquerading as plain text
        return b"\x00" not in contents[:1024]
    return False
