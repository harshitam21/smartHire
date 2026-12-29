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


def _build_type_prompt_guidance(
    itype: str,
    difficulty: str,
    domain: str,
    skills: Optional[List[str]],
    candidate_summary: Optional[str],
    num_questions: int,
) -> str:
    """Build strictly scoped Gemini instructions so question styles never bleed across round types."""
    skills_str = ", ".join(skills) if skills else "General Software Engineering"
    summary_str = candidate_summary or "Not provided"

    if itype == "hr":
        return (
            f"You are an experienced People Partner / HR interviewer conducting a conversational HR round "
            f"at '{difficulty}' level for '{domain}'.\n"
            "STRICT RULES:\n"
            "- Generate ONLY conversational HR questions focused on PERSONALITY & WORKPLACE ETHICS: integrity under pressure, "
            "honesty/transparency, empathy, humility/coachability, value alignment, ethical dilemmas, and emotional composure.\n"
            "- Do NOT ask any coding, programming language, framework, SQL, DevOps, or system-design questions.\n"
            f"Generate exactly {num_questions} conversational HR prompts as a JSON array of objects:\n"
            '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 3-5 short personality/ethics themes, "tips": string}'
        )

    if itype == "behavioral":
        return (
            f"You are an engineering leadership & ethics interviewer conducting a conversational behavioral (STAR) round "
            f"at '{difficulty}' level for '{domain}'.\n"
            f"Candidate background (context only): {summary_str}\n"
            "STRICT RULES:\n"
            "- Generate ONLY situational and past-experience behavioral questions (STAR) designed to evaluate PERSONALITY, "
            "ETHICAL INTEGRITY, empathy, owning mistakes honestly, standing up for fairness/privacy, crediting teammates, and composure.\n"
            "- Do NOT ask technical trivia, framework syntax, or system-design theory questions.\n"
            f"Generate exactly {num_questions} conversational behavioral prompts as a JSON array of objects:\n"
            '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 3-5 short personality/ethics/STAR themes, "tips": string}'
        )

    if itype == "aptitude":
        return (
            f"You are an analytical assessment designer creating a question-based Aptitude & Logical Reasoning test "
            f"at '{difficulty}' level for '{domain}'.\n"
            "STRICT RULES:\n"
            "- Generate ONLY quantitative reasoning, probability/estimation puzzles, algorithmic complexity deduction, "
            "root-cause logical elimination, and structured analytical brainteasers.\n"
            "- Do NOT ask HR/culture-fit questions or framework-specific API trivia.\n"
            f"Generate exactly {num_questions} concise aptitude problems as a JSON array of objects:\n"
            '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 3-5 key reasoning steps/concepts, "tips": string}'
        )

    if itype == "comprehensive":
        return (
            f"You are an expert interviewer designing a balanced comprehensive assessment at '{difficulty}' difficulty "
            f"for '{domain}'.\nCandidate skills: {skills_str}\nCandidate summary: {summary_str}\n\n"
            f"Generate exactly {num_questions} questions mixing technical engineering, behavioral STAR, HR alignment, and analytical reasoning.\n"
            "Return a JSON array of objects with keys: question, category, difficulty, expected_keywords (4-6 short strings), tips."
        )

    # Default: technical
    return (
        f"You are a senior technical interviewer designing a question-based '{difficulty}' technical assessment "
        f"in domain '{domain}'.\n"
        f"Candidate skills: {skills_str}\n"
        f"Candidate summary: {summary_str}\n"
        "STRICT RULES:\n"
        "- Generate ONLY hands-on technical engineering, architecture, debugging, data modeling, and scalability questions.\n"
        "- Do NOT ask generic HR motivation questions.\n"
        f"Generate exactly {num_questions} technical questions as a JSON array of objects:\n"
        '{"question": string, "category": string, "difficulty": string, "expected_keywords": array of 4-6 short technical concepts, "tips": string}'
    )


def generate_questions_with_gemini(
    interview_type: str,
    difficulty: str,
    domain: str,
    skills: Optional[List[str]] = None,
    candidate_summary: Optional[str] = None,
    num_questions: int = 5,
) -> Optional[List[Dict[str, Any]]]:
    """
    Generate type-specific interview questions using the Google Gemini REST API.
    Returns None if GEMINI_API_KEY is not configured or if the API call fails.
    """
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        return None

    itype = (interview_type or "technical").lower()
    mode = get_interview_mode(itype)
    prompt = _build_type_prompt_guidance(
        itype=itype,
        difficulty=difficulty,
        domain=domain,
        skills=skills,
        candidate_summary=candidate_summary,
        num_questions=num_questions,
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
            return None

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
                "source": f"Gemini AI ({settings.GEMINI_MODEL})",
                "time_limit_seconds": 120,
            })
        validated = filter_and_validate_questions(itype, results)
        for idx, q in enumerate(validated, start=1):
            q["id"] = idx
        return validated if validated else None
    except Exception as exc:
        logger.warning("Gemini question generation failed, using type-specific fallback: %s", exc)
        return None


def _build_skill_question(skill: str, difficulty: str) -> Dict[str, Any]:
    """Build a focused technical question tailored to a candidate skill when LLM generation is unavailable."""
    skill_clean = skill.strip()
    return {
        "question": (
            f"Walk through how you have applied {skill_clean} in production, including key architectural "
            f"trade-offs, performance tuning, and failure-handling considerations."
        ),
        "category": f"{skill_clean} Engineering",
        "difficulty": difficulty,
        "expected_keywords": [skill_clean.lower(), "architecture", "performance", "trade-offs", "testing"],
        "tips": f"Ground your answer in a concrete system or feature you built with {skill_clean}.",
        "source": f"Tailored from Resume Skill ({skill_clean})",
    }


def _synthesize_fallback_questions(
    interview_type: str,
    difficulty: str,
    domain: str,
    skills: Optional[List[str]],
    num_questions: int,
) -> List[Dict[str, Any]]:
    """Deterministic type-strict fallback generator ensuring zero technical bleed into HR/Behavioral."""
    itype = (interview_type or "technical").lower()
    mode = get_interview_mode(itype)
    domain_name = domain.strip() or "this role"
    selected: List[Dict[str, Any]] = []
    seen = set()

    # Only inject technical resume skills for technical or comprehensive rounds
    if skills and itype in {"technical", "comprehensive"}:
        for skill in [s.strip() for s in skills if isinstance(s, str) and s.strip()][:2]:
            q = _build_skill_question(skill, difficulty)
            if q["question"] not in seen:
                seen.add(q["question"])
                selected.append(q)

    prompts_by_type: Dict[str, List[Dict[str, Any]]] = {
        "technical": [
            {
                "question": f"How do synchronous and asynchronous execution differ in {domain_name}, and how do event loops or concurrency prevent I/O bottlenecks?",
                "category": "Concurrency & Fundamentals",
                "expected_keywords": ["async", "event loop", "non-blocking", "concurrency", "throughput"],
                "tips": "Contrast CPU-bound vs I/O-bound workloads with a practical example.",
            },
            {
                "question": f"How would you design a scalable relational database schema and indexing strategy for high-throughput APIs in {domain_name}?",
                "category": "Data & System Design",
                "expected_keywords": ["schema", "indexing", "connection pooling", "normalization", "latency"],
                "tips": "Cover read/write index trade-offs, query plans, and pooling.",
            },
            {
                "question": "What strategies do you use to isolate failures, invalidate caches safely, and catch latency regressions in production?",
                "category": "Reliability & Caching",
                "expected_keywords": ["caching", "observability", "retries", "timeouts", "metrics"],
                "tips": "Discuss cache invalidation, structured logging, and circuit breaking.",
            },
            {
                "question": "Describe how you enforce API authentication, least-privilege authorization, and input validation end to end.",
                "category": "Application Security",
                "expected_keywords": ["authentication", "authorization", "validation", "cors", "rate limiting"],
                "tips": "Mention token hygiene, permission checks, and server-side validation.",
            },
            {
                "question": "Explain how you structure modular code and automated tests so critical regressions are caught before deployment.",
                "category": "Architecture & Testing",
                "expected_keywords": ["modularity", "unit testing", "integration", "ci/cd", "mocking"],
                "tips": "Highlight separation of concerns and contract/regression test coverage.",
            },
        ],
        "aptitude": [
            {
                "question": "A web endpoint's p95 latency doubled after a release while CPU utilization stayed flat at 25%. Walk through your step-by-step logical deduction to isolate the bottleneck.",
                "category": "Analytical Deduction",
                "expected_keywords": ["hypothesis", "database", "locks", "network", "elimination"],
                "tips": "Show systematic elimination from downstream waits and locks to payload size.",
            },
            {
                "question": "You have 100 GB of unsorted log records on disk and 4 GB of RAM. Design an exact logical strategy to find the top 10 most frequent entries.",
                "category": "Quantitative Estimation",
                "expected_keywords": ["partitioning", "hashing", "memory", "complexity", "merge"],
                "tips": "Analyze memory bounds, disk passes, and time/space trade-offs step by step.",
            },
            {
                "question": "Three servers handle traffic at failure probabilities 2%, 3%, and 5% independently. Estimate system reliability when any two must stay healthy, and explain your reasoning.",
                "category": "Probability & Logic",
                "expected_keywords": ["probability", "independence", "redundancy", "edge case", "calculation"],
                "tips": "Break down the complementary failure combinations clearly.",
            },
            {
                "question": "A cache achieves an 85% hit rate with 2 ms hit latency and 42 ms miss latency. What is the effective average latency, and how much traffic reduction occurs on the origin?",
                "category": "Quantitative Problem Solving",
                "expected_keywords": ["weighted average", "latency", "hit ratio", "throughput", "calculation"],
                "tips": "Calculate 0.85 * 2 + 0.15 * 42 and explain why the 15% misses dominate tail latency.",
            },
            {
                "question": "Two clocks drift: Clock A gains 3 minutes per hour and Clock B loses 2 minutes per hour. Starting together at noon, after how many real hours will they be 1 hour apart?",
                "category": "Logical Reasoning",
                "expected_keywords": ["relative rate", "difference", "ratio", "verification", "logic"],
                "tips": "Compute the combined divergence rate of 5 minutes per hour.",
            },
        ],
        "hr": [
            {
                "question": "Suppose you are asked to cut corners on quality or withhold a known risk so a launch hits its deadline. How would you respond ethically, and what guides your decision?",
                "category": "Workplace Ethics & Integrity",
                "expected_keywords": ["honesty", "transparency", "integrity", "escalation", "fairness"],
                "tips": "Be candid about where you draw ethical boundaries and how you communicate risk constructively.",
            },
            {
                "question": "Tell me about a time you received tough critical feedback that felt unfair at first. What did your reaction reveal about your personality and growth mindset?",
                "category": "Personality, Humility & EQ",
                "expected_keywords": ["humility", "reflection", "empathy", "coachability", "growth"],
                "tips": "Highlight emotional self-regulation, active listening, and genuine self-reflection.",
            },
            {
                "question": f"What personal values drive your best work in {domain_name}, and what workplace behaviors immediately conflict with your ethics?",
                "category": "Values & Culture Alignment",
                "expected_keywords": ["values", "respect", "accountability", "trust", "ethics"],
                "tips": "Share specific principles like fairness, psychological safety, and transparent credit-sharing.",
            },
            {
                "question": "How do you maintain empathy, fairness, and composure when collaborating with someone whose working style clashes sharply with yours?",
                "category": "Emotional Intelligence & Fit",
                "expected_keywords": ["empathy", "patience", "respect", "listening", "alignment"],
                "tips": "Show how you separate personality differences from shared outcomes without blame.",
            },
            {
                "question": "Imagine you notice a colleague taking credit for someone else's contribution or bypassing a data-privacy rule. What steps would you take?",
                "category": "Ethical Courage & Fairness",
                "expected_keywords": ["fairness", "privacy", "courage", "speaking up", "integrity"],
                "tips": "Explain how you address the issue respectfully, directly, and through proper channels.",
            },
        ],
        "behavioral": [
            {
                "question": "Tell me about a mistake or error in judgment you made that affected others. How did you own it honestly rather than shifting blame?",
                "category": "Ethical Accountability (STAR)",
                "expected_keywords": ["honesty", "ownership", "apology", "transparency", "learning"],
                "tips": "Describe the Situation, Task, your transparent Action, and the measurable Result.",
            },
            {
                "question": "Describe an ethical dilemma or fairness concern where speaking up felt uncomfortable or risky. What did you do and what was the outcome?",
                "category": "Ethical Courage & Values (STAR)",
                "expected_keywords": ["integrity", "ethics", "courage", "fairness", "result"],
                "tips": "Focus on your personal principles, respectful escalation, and how trust was preserved.",
            },
            {
                "question": "Share a time a teammate was struggling emotionally or professionally under pressure. How did your empathy and personality help turn things around?",
                "category": "Empathy & Interpersonal EQ (STAR)",
                "expected_keywords": ["empathy", "support", "listening", "trust", "teamwork"],
                "tips": "Show patience, genuine care, and how you supported them constructively.",
            },
            {
                "question": "Describe a heated disagreement with a stakeholder or peer where compromise required setting your ego aside. How did you handle it?",
                "category": "Humility & Conflict Resolution (STAR)",
                "expected_keywords": ["humility", "listening", "respect", "compromise", "outcome"],
                "tips": "Highlight calm demeanor, active listening, and shared goals over winning an argument.",
            },
            {
                "question": "Tell me about a time you gave someone fair credit, protected sensitive information, or refused a shortcut when nobody was watching.",
                "category": "Personal Integrity (STAR)",
                "expected_keywords": ["integrity", "credit", "privacy", "responsibility", "trust"],
                "tips": "Use STAR to show consistent ethical behavior even without external oversight.",
            },
        ],
    }

    if itype == "comprehensive":
        candidate_pools = (
            prompts_by_type["technical"][:2]
            + prompts_by_type["behavioral"][:1]
            + prompts_by_type["hr"][:1]
            + prompts_by_type["aptitude"][:1]
        )
    else:
        # Strict isolation: single-type interviews only pull from their own category
        candidate_pools = prompts_by_type.get(itype, prompts_by_type["technical"])

    for item in candidate_pools:
        if len(selected) >= num_questions:
            break
        if item["question"] not in seen:
            seen.add(item["question"])
            q_copy = dict(item)
            q_copy["difficulty"] = difficulty
            q_copy["interview_type"] = itype
            q_copy["interview_mode"] = mode
            q_copy["source"] = f"{itype.title()} ({mode.replace('_', ' ').title()})"
            selected.append(q_copy)

    result = []
    for idx, q in enumerate(selected[:num_questions], start=1):
        q["id"] = idx
        q["interview_type"] = itype
        q["interview_mode"] = mode
        q["time_limit_seconds"] = 120
        result.append(q)
    return result


def generate_interview_questions(
    interview_type: str = "technical",
    difficulty: str = "mid",
    domain: str = "Software Engineering",
    skills: Optional[List[str]] = None,
    candidate_summary: Optional[str] = None,
    num_questions: int = 5
) -> List[Dict[str, Any]]:
    """
    Generate type-specific interview questions:
    - technical / aptitude: question_based
    - hr / behavioral: conversational
    - comprehensive: mixed
    """
    gemini_questions = generate_questions_with_gemini(
        interview_type=interview_type,
        difficulty=difficulty,
        domain=domain,
        skills=skills,
        candidate_summary=candidate_summary,
        num_questions=num_questions,
    )
    if gemini_questions:
        if len(gemini_questions) < num_questions:
            fallback = _synthesize_fallback_questions(
                interview_type=interview_type,
                difficulty=difficulty,
                domain=domain,
                skills=skills,
                num_questions=num_questions,
            )
            seen = {q["question"].lower() for q in gemini_questions}
            for item in fallback:
                if len(gemini_questions) >= num_questions:
                    break
                if item["question"].lower() not in seen:
                    seen.add(item["question"].lower())
                    gemini_questions.append(item)
            for idx, q in enumerate(gemini_questions[:num_questions], start=1):
                q["id"] = idx
        return gemini_questions[:num_questions]

    return _synthesize_fallback_questions(
        interview_type=interview_type,
        difficulty=difficulty,
        domain=domain,
        skills=skills,
        num_questions=num_questions,
    )
