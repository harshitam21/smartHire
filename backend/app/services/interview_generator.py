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


def _build_difficulty_guidance(difficulty: str) -> str:
    """Return balanced scope, complexity, and phrasing constraints for the target level."""
    lvl = (difficulty or "mid").lower()
    if lvl == "entry":
        return (
            "DIFFICULTY CALIBRATION — ENTRY / JUNIOR LEVEL (BALANCED):\n"
            "- Target a realistic new-grad / 0–1 yr junior engineer interview — neither trivial textbook definitions nor senior system-design marathons.\n"
            "- Avoid bare 'What is X?' recall questions; instead ask practical 'how / why / when / compare / debug' questions tied to a small-to-medium app, API, query, or project.\n"
            "- Keep each question clear and answerable in 1–2 concise sentences (~20–38 words) focusing on one core scenario or comparison.\n"
            "- Appropriate scope: core fundamentals applied in practice, data structures & complexity basics, clean REST/DB modeling, simple bug diagnosis, testing, and explaining real trade-offs at single-service scale.\n"
            "- Avoid: multi-region distributed consensus, sharding clusters, Kafka/Kubernetes internals, or 4-part mega-prompts.\n"
        )
    if lvl == "senior":
        return (
            "DIFFICULTY CALIBRATION — SENIOR LEVEL:\n"
            "- Ask realistic architecture, scalability, reliability, performance optimization, and trade-off questions.\n"
            "- Keep each question focused and concise (1–2 sentences).\n"
        )
    if lvl == "lead":
        return (
            "DIFFICULTY CALIBRATION — LEAD / STAFF LEVEL:\n"
            "- Ask high-leverage system strategy, multi-service architecture, failure-domain isolation, capacity planning, and technical leadership questions.\n"
            "- Keep each question focused and concise (1–2 sentences).\n"
        )
    return (
        "DIFFICULTY CALIBRATION — MID LEVEL:\n"
        "- Ask practical implementation, API/data modeling, testing, debugging, and everyday trade-off questions.\n"
        "- Keep each question clear and concise (1–2 sentences) — avoid over-engineered multi-part prompts.\n"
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
    lvl = (difficulty or "mid").lower()
    interviewer_persona = (
        "friendly, encouraging interviewer"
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
            f"{resume_block}"
            f"{scope_rule}"
            f"Generate exactly {num_questions} questions mixing technical engineering, behavioral STAR, HR alignment, and analytical reasoning.\n"
            "Return a JSON array of objects with keys: question, category, difficulty, expected_keywords (4-6 short strings), tips."
        )

    # Default: technical
    tech_focus = (
        f"- Generate foundational concepts, basic practical coding/usage, simple debugging, and clear explanation questions core to '{domain}'.\n"
        if lvl == "entry"
        else f"- Generate hands-on technical engineering, debugging, API/data modeling, and performance questions core to '{domain}'.\n"
    )
    if is_resume_based:
        return (
            f"You are a {interviewer_persona} designing a RESUME-BASED '{difficulty}' technical assessment "
            f"for '{domain}'.\n"
            f"{difficulty_block}"
            f"{resume_block}"
            "STRICT RULES:\n"
            f"{tech_focus}"
            "- Anchor questions directly in the candidate's listed resume skills, technologies, and projects.\n"
            "- Do NOT ask generic HR motivation questions.\n"
            f"Generate exactly {num_questions} concise technical questions as a JSON array of objects:\n"
            '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 3-5 short technical concepts, "tips": string}'
        )

    return (
        f"You are a {interviewer_persona} designing a question-based '{difficulty}' technical assessment "
        f"strictly for the role '{domain}'.\n"
        f"{difficulty_block}"
        "STRICT RULES:\n"
        f"{tech_focus}"
        f"- Do NOT ask AI/ML, Computer Vision, RAG, NLP, LLM, or Data Science questions unless '{domain}' itself explicitly asks for AI, ML, NLP, Computer Vision, or Data Science.\n"
        "- Do NOT ask generic HR motivation questions.\n"
        f"Generate exactly {num_questions} concise technical questions as a JSON array of objects:\n"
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
            "temperature": 0.65,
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
