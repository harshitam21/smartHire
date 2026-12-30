"""
SmartHire AI — Interview Question Generator
Produces strictly type-specific questions and interaction modes:
- technical / aptitude  -> question_based
- hr / behavioral       -> conversational
- comprehensive         -> mixed
"""

import json
import logging
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import settings
from app.services.guardrails import filter_and_validate_questions

logger = logging.getLogger(__name__)

INTERVIEW_MODE_BY_TYPE: Dict[str, str] = {
    "technical": "question_based",
    "aptitude": "question_based",
    "hr": "conversational",
    "behavioral": "conversational",
    "comprehensive": "mixed",
}


def get_interview_mode(interview_type: str) -> str:
    """Return 'question_based', 'conversational', or 'mixed' for the given interview type."""
    return INTERVIEW_MODE_BY_TYPE.get((interview_type or "technical").lower(), "question_based")


def _build_question_style_rules(difficulty: str, is_resume_based: bool) -> str:
    """Enforce crisp, natural human-interviewer phrasing with zero bloated backstories."""
    lvl = (difficulty or "mid").lower()
    if lvl == "entry":
        example = (
            'GOOD: "Why would you use a Python set instead of a list for checking active tokens?"\n'
            'GOOD: "How do you avoid hitting the database repeatedly when loading related records?"\n'
            'BAD: "In your Flask API, you notice that modifying a default mutable argument like a list retains items across HTTP requests. Why does this happen and how should you fix it?"\n'
        )
    elif lvl in {"senior", "lead"}:
        example = (
            'GOOD: "How would you handle cache invalidation across multiple API instances?"\n'
            'GOOD: "When would you pick a message queue over a synchronous REST call?"\n'
            'BAD: "In the context of building a high-throughput distributed pipeline, how do you mitigate latency spikes while ensuring eventual consistency and zero data loss across regions?"\n'
        )
    else:
        example = (
            'GOOD: "How do you safely handle partial failures when calling an external API?"\n'
            'GOOD: "When would you add a database index, and what trade-off does it introduce?"\n'
            'BAD: "A background worker script crashes intermittently due to malformed webhook payloads. Explain the root cause, write a mitigation plan, and describe how you monitor regressions."\n'
        )

    framework_rule = (
        "- Reference ONE concrete skill or project from the resume per question — never stack multiple technologies into one sentence.\n"
        if is_resume_based
        else "- Do NOT invent specific frameworks (like Flask vs Django) unless the role title names them; keep questions language/role-appropriate.\n"
    )
    return (
        "QUESTION STYLE (STRICT — SOUND LIKE A REAL HUMAN INTERVIEWER):\n"
        "- Write crisp, direct, conversational questions — 1 short sentence (~10–22 words), ONE question per item.\n"
        "- NO fake scenario preambles (never start with 'In your Flask API, you notice...', 'In the context of...', 'A background worker crashes intermittently...').\n"
        "- NO multi-part stacked prompts ('Explain X, why Y happens, and how you would fix Z').\n"
        f"{framework_rule}"
        f"{example}"
    )


def _build_difficulty_guidance(difficulty: str) -> str:
    """Return balanced scope and complexity for the target level."""
    lvl = (difficulty or "mid").lower()
    if lvl == "entry":
        return (
            "DIFFICULTY — ENTRY / JUNIOR (BALANCED):\n"
            "- Realistic new-grad / 0–1 yr interview depth: practical 'how / why / when' thinking, not bare textbook definitions ('What is a list?').\n"
            "- Avoid senior distributed systems, sharding, consensus, or Kafka/Kubernetes internals.\n"
        )
    if lvl == "senior":
        return (
            "DIFFICULTY — SENIOR:\n"
            "- Architecture, scalability, reliability, performance, and trade-offs.\n"
        )
    if lvl == "lead":
        return (
            "DIFFICULTY — LEAD / STAFF:\n"
            "- System strategy, multi-service architecture, failure isolation, capacity planning, and technical leadership.\n"
        )
    return (
        "DIFFICULTY — MID:\n"
        "- Practical implementation, API/data modeling, testing, debugging, and everyday trade-offs.\n"
    )


def _build_type_prompt_guidance(
    itype: str,
    difficulty: str,
    domain: str,
    skills: Optional[List[str]],
    candidate_summary: Optional[str],
    num_questions: int,
    interview_source: str = "role_based",
) -> str:
    """Build strictly role-based or explicitly resume-based Gemini instructions calibrated to difficulty."""
    is_resume_based = (interview_source or "role_based").lower() == "resume_based"
    difficulty_block = _build_difficulty_guidance(difficulty)
    style_block = _build_question_style_rules(difficulty, is_resume_based)
    lvl = (difficulty or "mid").lower()
    interviewer_persona = (
        "friendly, practical interviewer"
        if lvl == "entry"
        else "experienced interviewer"
        if lvl == "mid"
        else "senior interviewer"
    )

    resume_block = ""
    if is_resume_based:
        clean_skills = [str(s).strip() for s in (skills or []) if str(s).strip()][:20]
        clean_summary = (candidate_summary or "").strip()[:1200]
        parts = []
        if clean_skills:
            parts.append(f"Candidate Resume Skills & Technologies: {', '.join(clean_skills)}")
        if clean_summary:
            parts.append(f"Candidate Experience & Summary:\n{clean_summary}")
        if parts:
            resume_block = (
                "\nRESUME CONTEXT (tailor questions directly to this candidate's background, projects, and listed skills):\n"
                + "\n".join(parts)
                + "\n"
            )

    if itype == "hr":
        return (
            f"You are a warm People Partner / HR interviewer conducting a conversational HR round "
            f"at '{difficulty}' level for '{domain}'.\n"
            f"{difficulty_block}"
            f"{style_block}"
            f"{resume_block}"
            "STRICT RULES:\n"
            "- Generate ONLY conversational HR questions focused on PERSONALITY & WORKPLACE ETHICS: integrity under pressure, "
            "honesty/transparency, empathy, humility/coachability, value alignment, ethical dilemmas, and emotional composure.\n"
            "- Do NOT ask any coding, programming language, framework, SQL, DevOps, AI/ML, or system-design questions.\n"
            f"Generate exactly {num_questions} conversational HR prompts as a JSON array of objects:\n"
            '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 3-5 short personality/ethics themes, "tips": string}'
        )

    if itype == "behavioral":
        return (
            f"You are a {interviewer_persona} conducting a conversational behavioral (STAR) round "
            f"at '{difficulty}' level for '{domain}'.\n"
            f"{difficulty_block}"
            f"{style_block}"
            f"{resume_block}"
            "STRICT RULES:\n"
            "- Generate ONLY situational and past-experience behavioral questions (STAR) designed to evaluate PERSONALITY, "
            "ETHICAL INTEGRITY, empathy, owning mistakes honestly, standing up for fairness/privacy, crediting teammates, and composure.\n"
            "- For entry level, phrase scenarios around college projects, internships, hackathons, or team assignments.\n"
            "- Do NOT ask technical trivia, framework syntax, AI/ML, or system-design theory questions.\n"
            f"Generate exactly {num_questions} conversational behavioral prompts as a JSON array of objects:\n"
            '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 3-5 short personality/ethics/STAR themes, "tips": string}'
        )

    if itype == "aptitude":
        apt_rule = (
            "- For entry level, ask straightforward logic, basic probability, simple time-complexity (O(n) vs O(log n)), and clean step-by-step reasoning puzzles solvable mentally in 1–2 minutes.\n"
            if lvl == "entry"
            else "- Generate ONLY quantitative reasoning, probability/estimation puzzles, algorithmic complexity deduction, root-cause logical elimination, and structured analytical brainteasers.\n"
        )
        return (
            f"You are an analytical assessment designer creating a question-based Aptitude & Logical Reasoning test "
            f"at '{difficulty}' level for '{domain}'.\n"
            f"{difficulty_block}"
            f"{style_block}"
            f"{resume_block}"
            "STRICT RULES:\n"
            f"{apt_rule}"
            "- Do NOT ask HR/culture-fit questions or framework-specific API trivia.\n"
            f"Generate exactly {num_questions} concise aptitude problems as a JSON array of objects:\n"
            '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 3-5 key reasoning steps/concepts, "tips": string}'
        )

    if itype == "comprehensive":
        scope_rule = (
            "- Ground technical questions directly in the candidate's listed resume skills and experience.\n"
            if is_resume_based
            else f"- Only include AI/ML, Computer Vision, RAG, NLP, or LLM topics if '{domain}' explicitly requests them.\n"
        )
        return (
            f"You are a {interviewer_persona} designing a balanced comprehensive assessment at '{difficulty}' difficulty "
            f"for '{domain}'.\n"
            f"{difficulty_block}"
            f"{style_block}"
            f"{resume_block}"
            f"{scope_rule}"
            f"Generate exactly {num_questions} questions mixing technical engineering, behavioral STAR, HR alignment, and analytical reasoning.\n"
            "Return a JSON array of objects with keys: question, category, difficulty, expected_keywords (4-6 short strings), tips."
        )

    # Default: technical
    tech_focus = (
        f"- Cover practical fundamentals, data structures, debugging, API/DB basics, and clean code trade-offs core to '{domain}'.\n"
        if lvl == "entry"
        else f"- Cover hands-on technical engineering, debugging, API/data modeling, and performance trade-offs core to '{domain}'.\n"
    )
    if is_resume_based:
        return (
            f"You are a {interviewer_persona} designing a RESUME-BASED '{difficulty}' technical assessment "
            f"for '{domain}'.\n"
            f"{difficulty_block}"
            f"{style_block}"
            f"{resume_block}"
            "STRICT RULES:\n"
            f"{tech_focus}"
            "- Anchor questions directly in the candidate's listed resume skills, technologies, and projects.\n"
            "- Do NOT ask generic HR motivation questions.\n"
            f"Generate exactly {num_questions} crisp technical questions as a JSON array of objects:\n"
            '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 3-5 short technical concepts, "tips": string}'
        )

    return (
        f"You are a {interviewer_persona} designing a question-based '{difficulty}' technical assessment "
        f"strictly for the role '{domain}'.\n"
        f"{difficulty_block}"
        f"{style_block}"
        "STRICT RULES:\n"
        f"{tech_focus}"
        f"- Do NOT ask AI/ML, Computer Vision, RAG, NLP, LLM, or Data Science questions unless '{domain}' itself explicitly asks for AI, ML, NLP, Computer Vision, or Data Science.\n"
        "- Do NOT ask generic HR motivation questions.\n"
        f"Generate exactly {num_questions} crisp technical questions as a JSON array of objects:\n"
        '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 3-5 short technical concepts, "tips": string}'
    )


def generate_questions_with_gemini(
    interview_type: str,
    difficulty: str,
    domain: str,
    skills: Optional[List[str]] = None,
    candidate_summary: Optional[str] = None,
    num_questions: int = 5,
    interview_source: str = "role_based",
) -> List[Dict[str, Any]]:
    """
    Generate type-specific interview questions using the Google Gemini REST API.
    Raises RuntimeError if GEMINI_API_KEY is not configured or the API call fails.
    """
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured for question generation.")

    itype = (interview_type or "technical").lower()
    source_kind = "resume_based" if (interview_source or "").lower() == "resume_based" else "role_based"
    mode = get_interview_mode(itype)
    prompt = _build_type_prompt_guidance(
        itype=itype,
        difficulty=difficulty,
        domain=domain,
        skills=skills,
        candidate_summary=candidate_summary,
        num_questions=num_questions,
        interview_source=source_kind,
    )

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.GEMINI_MODEL}:generateContent?key={api_key}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.45,
        },
    }

    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()

        raw_text = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
        )
        parsed = json.loads(raw_text)
        if not isinstance(parsed, list) or not parsed:
            raise ValueError("Gemini returned an empty or invalid question list.")

        results: List[Dict[str, Any]] = []
        for idx, item in enumerate(parsed[:num_questions], start=1):
            if not isinstance(item, dict) or "question" not in item:
                continue
            results.append({
                "id": idx,
                "question": item["question"],
                "category": item.get("category", itype.title()),
                "difficulty": item.get("difficulty", difficulty),
                "expected_keywords": item.get("expected_keywords", []),
                "tips": item.get("tips", ""),
                "interview_type": itype,
                "interview_mode": mode,
                "interview_source": source_kind,
                "source": f"Gemini AI ({settings.GEMINI_MODEL})",
                "time_limit_seconds": 120,
            })
        validated = filter_and_validate_questions(itype, results)
        for idx, q in enumerate(validated, start=1):
            q["id"] = idx
        if not validated:
            raise ValueError("No valid type-isolated questions returned by Gemini.")
        return validated
    except RuntimeError:
        raise
    except Exception as exc:
        logger.warning("Gemini question generation failed: %s", exc)
        raise RuntimeError(f"Gemini question generation failed: {exc}") from exc


def generate_interview_questions(
    interview_type: str = "technical",
    difficulty: str = "mid",
    domain: str = "Software Engineering",
    skills: Optional[List[str]] = None,
    candidate_summary: Optional[str] = None,
    num_questions: int = 5,
    interview_source: str = "role_based",
) -> List[Dict[str, Any]]:
    """
    Generate type-specific interview questions via Gemini (no offline fallback):
    - interview_source='role_based': strictly role/type scoped (ignores resume)
    - interview_source='resume_based': tailored to candidate's resume skills & experience
    """
    source_kind = "resume_based" if (interview_source or "").lower() == "resume_based" else "role_based"
    gemini_questions = generate_questions_with_gemini(
        interview_type=interview_type,
        difficulty=difficulty,
        domain=domain,
        skills=skills if source_kind == "resume_based" else None,
        candidate_summary=candidate_summary if source_kind == "resume_based" else None,
        num_questions=num_questions,
        interview_source=source_kind,
    )
    return gemini_questions[:num_questions]
