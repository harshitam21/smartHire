"""
SmartHire AI — Scoring Engine
Computes rubric-based evaluation metrics for completed interview sessions.

Scoring rubric (from project specification):
  Communication  : 30%
  Confidence     : 25%
  Technical      : 30%
  Professionalism: 15%

Rating bands:
  90-100 Excellent | 75-89 Good | 60-74 Average | 40-59 Needs Improvement | <40 Poor
"""

from typing import List, Dict, Any, Optional
import difflib
import json
import logging
import os
import re
import math
import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _word_count(text: str) -> int:
    return len(text.split()) if text else 0


def _sentence_count(text: str) -> int:
    if not text:
        return 0
    sentences = re.split(r'[.!?]+', text.strip())
    return max(len([s for s in sentences if s.strip()]), 1)


def _avg_sentence_length(text: str) -> float:
    wc = _word_count(text)
    sc = _sentence_count(text)
    return wc / sc if sc else 0


_CONCEPT_SYNONYMS: Dict[str, List[str]] = {
    "state management": ["local state", "shared state", "global state", "usestate", "redux", "zustand", "context api", "stateful"],
    "component lifecycle": ["lifecycle", "mount", "unmount", "useeffect", "cleanup", "reusable components"],
    "re-rendering": ["re-render", "re-renders", "rerender", "rerendering", "render cycle", "teree renders", "tree renders"],
    "memoization": ["usememo", "usecallback", "react.memo", "memoize", "cache result"],
    "custom hooks": ["custom hook", "reusable hook", "hook logic"],
    "responsive design": ["responsive", "mobile first", "media query", "screen size", "viewport"],
    "utility-first css": ["utility classes", "tailwind", "tailwind css", "utility class"],
    "breakpoints": ["breakpoint", "sm md lg", "responsive breakpoint"],
    "lazy loading": ["lazy load", "react.lazy", "suspense", "defer loading", "on-demand"],
    "code splitting": ["code split", "dynamic import", "chunking", "bundle splitting"],
    "image optimization": ["optimize images", "webp", "srcset", "responsive images", "compress images"],
    "caching": ["cache", "browser cache", "http cache", "memoization", "redis", "stale-while-revalidate"],
    "bundle size": ["smaller bundle", "tree shaking", "minification", "bundle optimization"],
    "web vitals": ["lcp", "cls", "fid", "inp", "core web vitals", "page speed", "performance metrics"],
    "global state": ["shared state", "app state", "store", "redux", "zustand", "context api"],
    "prop drilling": ["passing props", "deep props", "avoid prop drilling"],
    "data flow": ["unidirectional", "props down", "state flow", "flux"],
    "scalability": ["scale", "scalable", "large applications", "modular", "maintainable"],
    "data fetching": ["fetch", "axios", "api call", "http request", "react query", "tanstack"],
    "async/await": ["async await", "asynchronous", "promises", "promise"],
    "loading states": ["loading state", "loader", "spinner", "skeleton", "isloading"],
    "error boundaries": ["error boundary", "error handling", "error state", "try catch", "fallback ui"],
    "user feedback": ["toast", "error message", "meaningful error", "loading indicator", "notification"],
    "retry mechanisms": ["retry", "exponential backoff", "refetch", "retrying"],
}

_DOMAIN_VOCAB = {
    "react", "component", "components", "state", "props", "hook", "hooks", "usestate", "useeffect",
    "usememo", "usecallback", "usecontext", "context", "redux", "zustand", "render", "re-render",
    "virtual", "dom", "async", "await", "promise", "fetch", "axios", "api", "endpoint", "loading",
    "error", "cache", "caching", "memoization", "bundle", "lazy", "splitting", "responsive", "grid",
    "flexbox", "tailwind", "database", "index", "sql", "pool", "schema", "scalability", "latency",
    "throughput", "memory", "thread", "concurrency", "architecture", "microservice", "docker", "token",
}


def _normalize_for_match(text: str) -> str:
    """Lowercase, split camelCase tokens, and replace separators with spaces for tolerant matching."""
    if not text:
        return ""
    split_camel = re.sub(r"([a-z])([A-Z])", r"\1 \2", text)
    lowered = split_camel.lower()
    cleaned = re.sub(r"[/_\-]+", " ", lowered)
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _keyword_matched(answer_norm: str, answer_tokens: List[str], kw: str) -> bool:
    """Check whether an expected keyword is covered via normalized match, stem, synonym, or close STT match."""
    kw_norm = _normalize_for_match(kw)
    if not kw_norm:
        return False

    candidates = [kw_norm]
    if kw.lower() in _CONCEPT_SYNONYMS:
        candidates.extend(_normalize_for_match(syn) for syn in _CONCEPT_SYNONYMS[kw.lower()])

    for cand in candidates:
        if not cand:
            continue
        if cand in answer_norm:
            return True
        cand_tokens = cand.split()
        # Plural/tense stem check for multi-word or single-word phrases
        if len(cand_tokens) == 1 and len(cand_tokens[0]) >= 5:
            stem = cand_tokens[0][:max(5, len(cand_tokens[0]) - 3)]
            if any(tok.startswith(stem) for tok in answer_tokens):
                return True
        # Sliding-window fuzzy match for minor STT slips (e.g. "teree renders" ~= "re renders")
        win = len(cand_tokens)
        if win >= 1 and len(answer_tokens) >= win:
            for i in range(len(answer_tokens) - win + 1):
                window_str = " ".join(answer_tokens[i:i + win])
                if difflib.SequenceMatcher(None, window_str, cand).ratio() >= 0.80:
                    return True
    return False


def _keyword_match_ratio(answer: str, expected_keywords: List[str]) -> float:
    """Return 0.0–1.0 ratio of expected keywords covered (including normalized/STT/synonym matches)."""
    if not expected_keywords or not answer:
        return 0.0
    answer_norm = _normalize_for_match(answer)
    answer_tokens = answer_norm.split()
    matched = sum(1 for kw in expected_keywords if _keyword_matched(answer_norm, answer_tokens, kw))
    return matched / len(expected_keywords)


def _rating_label(score: float) -> str:
    if score >= 90:
        return "Excellent"
    if score >= 75:
        return "Good"
    if score >= 60:
        return "Average"
    if score >= 40:
        return "Needs Improvement"
    return "Poor"


def _clamp(val: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, val))


# ---------------------------------------------------------------------------
# Per-question scoring helpers
# ---------------------------------------------------------------------------

_REASONING_CUES = {
    "because", "since", "therefore", "however", "although", "whereas", "instead", "tradeoff",
    "trade-off", "example", "prevent", "avoid", "improve", "reduce", "handle", "manage",
    "ensure", "when", "whenever", "allows", "enables", "helps", "separates", "reduces",
    "while", "until", "across", "only", "keep", "defer", "deferring", "trigger", "store",
}


def _evaluate_answers_semantically(items: List[Dict[str, Any]]) -> Dict[int, Dict[str, Any]]:
    """
    Use an LLM rubric evaluator (Groq or Gemini) to judge each answer semantically
    on understanding, correctness, reasoning, and clarity regardless of exact phrasing.
    Returns mapping: question_id -> {technical_score, communication_score, professionalism_score, reasoning}.
    """
    if not items:
        return {}

    payload_items = [
        {
            "question_id": it["question_id"],
            "question": it["question"],
            "category": it.get("category", ""),
            "reference_topics": it.get("expected_keywords", []),
            "student_answer": it["answer_text"],
        }
        for it in items
    ]

    system_prompt = (
        "You are a fair, experienced technical and behavioral interview evaluator. "
        "Grade each student's answer based on conceptual accuracy, reasoning depth, problem-solving logic, "
        "clarity, and relevance to the question asked.\n"
        "CRITICAL RULE: Do NOT rely on exact keyword matching. Every student explains concepts in their own words "
        "and may use valid alternative terminology, examples, or architectures. 'reference_topics' are ONLY optional "
        "hints — give full credit whenever the student demonstrates genuine understanding of the question, even if none "
        "of the exact reference words appear.\n"
        "Return strict JSON matching: "
        '{"evaluations": [{"question_id": int, "technical_score": number (0-100), '
        '"communication_score": number (0-100), "professionalism_score": number (0-100), '
        '"reasoning": "1-2 concise sentences explaining strengths and gaps in their reasoning"}]}.'
    )
    user_prompt = json.dumps({"questions_and_answers": payload_items}, ensure_ascii=False)

    parsed: Optional[Dict[str, Any]] = None

    groq_key = os.getenv("GROQ_API_KEY") or getattr(settings, "GROQ_API_KEY", "")
    if groq_key:
        try:
            resp = httpx.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                json={
                    "model": "openai/gpt-oss-20b",
                    "temperature": 0.2,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                },
                timeout=15.0,
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            parsed = json.loads(content)
        except Exception as exc:
            logger.warning("Groq semantic evaluation failed, checking fallback: %s", exc)
            parsed = None

    gemini_key = settings.GEMINI_API_KEY or os.getenv("GEMINI_API_KEY", "")
    if parsed is None and gemini_key:
        try:
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{settings.GEMINI_MODEL}:generateContent?key={gemini_key}"
            )
            resp = httpx.post(
                url,
                json={
                    "contents": [{"parts": [{"text": system_prompt + "\n\n" + user_prompt}]}],
                    "generationConfig": {
                        "temperature": 0.2,
                        "responseMimeType": "application/json",
                    },
                },
                timeout=18.0,
            )
            resp.raise_for_status()
            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(text)
        except Exception as exc:
            logger.warning("Gemini semantic evaluation failed, using local fallback: %s", exc)
            parsed = None

    if not isinstance(parsed, dict):
        return {}

    eval_map: Dict[int, Dict[str, Any]] = {}
    for entry in parsed.get("evaluations") or []:
        if not isinstance(entry, dict) or "question_id" not in entry:
            continue
        try:
            qid = int(entry["question_id"])
            eval_map[qid] = {
                "technical_score": _clamp(round(float(entry.get("technical_score", 0)), 1)),
                "communication_score": _clamp(round(float(entry.get("communication_score", 0)), 1)),
                "professionalism_score": _clamp(round(float(entry.get("professionalism_score", 0)), 1)),
                "reasoning": str(entry.get("reasoning") or "").strip(),
            }
        except (TypeError, ValueError):
            continue
    return eval_map


def _score_technical_for_question(
    answer_text: str,
    expected_keywords: List[str],
    question_text: str = "",
) -> float:
    """
    Offline semantic-tolerant fallback score (0-100) when LLM judge is unavailable.
    Prioritizes reasoning structure, explanation depth, vocabulary richness, and question alignment over exact keyword hits.
    """
    if not answer_text or not answer_text.strip():
        return 0.0

    wc = _word_count(answer_text)
    if wc >= 75:
        depth_score = 40.0
    elif wc >= 45:
        depth_score = 35.0
    elif wc >= 25:
        depth_score = 26.0
    elif wc >= 20:
        depth_score = 18.0
    elif wc >= 12:
        depth_score = 10.0
    else:
        depth_score = 5.0

    norm_tokens = set(_normalize_for_match(answer_text).split())
    vocab_diversity = len(norm_tokens) / wc if wc else 0.0
    q_tokens = {
        tok for tok in _normalize_for_match(question_text).split() if len(tok) >= 4
    }

    # Causal / comparative reasoning & structured explanation (up to 30 pts)
    reasoning_hits = len(norm_tokens & _REASONING_CUES)
    reasoning_score = min(30.0, reasoning_hits * 7.5 + (8.0 if vocab_diversity >= 0.65 and wc >= 25 else 0.0))

    # Relevance to question domain + engineering vocabulary (up to 20 pts)
    q_overlap = len(norm_tokens & q_tokens)
    domain_hits = len(norm_tokens & _DOMAIN_VOCAB)
    relevance_score = min(20.0, q_overlap * 5.0 + domain_hits * 3.5)

    # Optional reference concept alignment as small bonus only (up to 10 pts)
    keyword_ratio = _keyword_match_ratio(answer_text, expected_keywords)
    concept_bonus = min(10.0, keyword_ratio * 15.0)

    return _clamp(round(depth_score + reasoning_score + relevance_score + concept_bonus, 1))


def _score_communication_for_question(answer_text: str) -> float:
    """Score 0-100 based on response length, vocabulary diversity, and sentence structure."""
    if not answer_text or not answer_text.strip():
        return 0.0

    wc = _word_count(answer_text)
    sc = _sentence_count(answer_text)
    avg_sl = _avg_sentence_length(answer_text)
    unique_words = len(set(answer_text.lower().split()))
    vocab_diversity = unique_words / wc if wc else 0

    # Length component (up to 35 pts)
    if wc >= 80:
        length_score = 35.0
    elif wc >= 40:
        length_score = 25.0
    elif wc >= 15:
        length_score = 15.0
    else:
        length_score = 5.0

    # Sentence structure (up to 35 pts) — optimal avg sentence length is 12-25 words
    if 12 <= avg_sl <= 25:
        structure_score = 35.0
    elif 8 <= avg_sl < 12 or 25 < avg_sl <= 35:
        structure_score = 25.0
    elif sc >= 2:
        structure_score = 15.0
    else:
        structure_score = 8.0

    # Vocabulary diversity (up to 30 pts)
    diversity_score = min(vocab_diversity * 50, 30.0)

    return _clamp(length_score + structure_score + diversity_score)


def _score_confidence_for_question(
    duration_seconds: int,
    time_limit: int,
    audio_present: bool,
    video_present: bool,
    answer_text: str,
) -> float:
    """Score 0-100 based on timing, AV presence, and answer completeness."""
    if not answer_text or not answer_text.strip():
        return 0.0

    # Time usage component (up to 40 pts)
    # Ideal: used 30-80% of allocated time
    if time_limit > 0 and duration_seconds > 0:
        usage_ratio = duration_seconds / time_limit
        if 0.25 <= usage_ratio <= 0.85:
            time_score = 40.0
        elif 0.15 <= usage_ratio < 0.25 or 0.85 < usage_ratio <= 1.0:
            time_score = 30.0
        elif usage_ratio < 0.15:
            time_score = 15.0  # Too quick = possibly unsure
        else:
            time_score = 20.0  # Exceeded time
    else:
        time_score = 20.0

    # AV presence component (up to 30 pts)
    av_score = 0.0
    if video_present:
        av_score += 15.0
    if audio_present:
        av_score += 15.0

    # Answer completion (up to 30 pts)
    wc = _word_count(answer_text)
    if wc >= 50:
        completion_score = 30.0
    elif wc >= 25:
        completion_score = 22.0
    elif wc >= 10:
        completion_score = 14.0
    else:
        completion_score = 5.0

    return _clamp(time_score + av_score + completion_score)


def _score_professionalism_for_question(
    duration_seconds: int,
    time_limit: int,
    answer_text: str,
) -> float:
    """Score 0-100 based on time management and response organization."""
    if not answer_text or not answer_text.strip():
        return 0.0

    # Time management (up to 40 pts)
    if time_limit > 0 and duration_seconds > 0:
        usage_ratio = duration_seconds / time_limit
        if 0.3 <= usage_ratio <= 0.9:
            time_score = 40.0
        elif usage_ratio < 0.3:
            time_score = 20.0
        else:
            time_score = 25.0
    else:
        time_score = 25.0

    # Response organization — multiple sentences suggests structured thinking (up to 35 pts)
    sc = _sentence_count(answer_text)
    if sc >= 4:
        org_score = 35.0
    elif sc >= 2:
        org_score = 25.0
    else:
        org_score = 12.0

    # Courtesy / filler word avoidance (up to 25 pts)
    filler_words = ["um", "uh", "like", "basically", "actually", "you know", "i mean"]
    answer_lower = answer_text.lower()
    filler_count = sum(answer_lower.count(fw) for fw in filler_words)
    if filler_count == 0:
        courtesy_score = 25.0
    elif filler_count <= 2:
        courtesy_score = 18.0
    elif filler_count <= 5:
        courtesy_score = 10.0
    else:
        courtesy_score = 5.0

    return _clamp(time_score + org_score + courtesy_score)


# ---------------------------------------------------------------------------
# Feedback generators
# ---------------------------------------------------------------------------

def _generate_strengths(
    tech_score: float,
    comm_score: float,
    conf_score: float,
    prof_score: float,
    per_question: List[Dict[str, Any]],
) -> List[str]:
    strengths = []
    if tech_score >= 75:
        strengths.append("Strong technical knowledge — demonstrated solid understanding of core concepts and industry-relevant keywords.")
    if comm_score >= 75:
        strengths.append("Excellent communication skills — answers were well-structured with clear and concise language.")
    if conf_score >= 75:
        strengths.append("High confidence level — maintained composure with appropriate response pacing and media engagement.")
    if prof_score >= 75:
        strengths.append("Professional demeanor — responses were organized, timely, and free of filler language.")

    answered_q = [q for q in per_question if q.get("answered")]
    high_q = [q for q in answered_q if q.get("overall", 0) >= 85]
    if high_q:
        strengths.append(f"Exceptional performance on {len(high_q)} of {len(answered_q)} answered questions with scores above 85%.")

    if not strengths:
        if tech_score >= 50 or comm_score >= 50:
            strengths.append("Shows foundational understanding — with targeted practice, scores can improve significantly.")
        else:
            strengths.append("Completed the interview session, demonstrating willingness to participate and improve.")

    return strengths


def _generate_weaknesses(
    tech_score: float,
    comm_score: float,
    conf_score: float,
    prof_score: float,
    per_question: List[Dict[str, Any]],
) -> List[str]:
    weaknesses = []
    if tech_score < 60:
        weaknesses.append("Technical depth needs improvement — several expected keywords and concepts were missing from responses.")
    if comm_score < 60:
        weaknesses.append("Communication clarity could be enhanced — consider structuring answers with clearer sentence flow and vocabulary.")
    if conf_score < 60:
        weaknesses.append("Confidence signals were low — ensure camera and microphone are active, and use the full allotted time thoughtfully.")
    if prof_score < 60:
        weaknesses.append("Professionalism can be strengthened — work on reducing filler words and improving answer organization.")

    answered_q = [q for q in per_question if q.get("answered")]
    low_q = [q for q in answered_q if q.get("overall", 100) < 40]
    if low_q:
        weaknesses.append(f"Struggled on {len(low_q)} of {len(answered_q)} answered questions — review those topic areas for deeper study.")

    if not weaknesses:
        weaknesses.append("No major weaknesses identified — continue refining edge-case knowledge and advanced problem-solving.")

    return weaknesses


def _generate_improvement_suggestions(
    tech_score: float,
    comm_score: float,
    conf_score: float,
    prof_score: float,
) -> List[str]:
    suggestions = []

    if tech_score < 75:
        suggestions.append("Review core technical concepts and practice articulating solutions using industry-standard terminology.")
        suggestions.append("Study common system design patterns, data structures, and framework-specific internals for your tech stack.")
    if comm_score < 75:
        suggestions.append("Practice mock interviews with a focus on the STAR method (Situation, Task, Action, Result) for structured answers.")
        suggestions.append("Read technical articles and explain concepts aloud to improve vocabulary and articulation speed.")
    if conf_score < 75:
        suggestions.append("Conduct practice sessions with camera and microphone enabled to build comfort with recorded interviews.")
        suggestions.append("Use the full time allocation — rushed answers signal uncertainty even when the content is correct.")
    if prof_score < 75:
        suggestions.append("Record yourself answering questions and review for filler words, pacing, and answer organization.")
        suggestions.append("Prepare a brief outline before answering each question to deliver organized, concise responses.")

    if not suggestions:
        suggestions.append("Continue practicing to maintain and sharpen your excellent interview performance.")
        suggestions.append("Explore advanced topics in your domain to stay ahead in senior-level interview rounds.")

    return suggestions


# ---------------------------------------------------------------------------
# Main scoring function
# ---------------------------------------------------------------------------

def compute_session_scores(
    questions: List[Dict[str, Any]],
    responses: List[Dict[str, Any]],
    proctoring_events: Optional[List[Dict[str, Any]]] = None,
    session_visual_summary: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Compute rubric-based evaluation scores for a completed interview session.

    Args:
        questions: List of question dicts (each with 'id', 'expected_keywords', etc.)
        responses: List of response dicts (each with 'question_id', 'answer_text', etc.)

    Returns:
        Dict with communication_score, confidence_score, technical_score,
        professionalism_score, overall_score, strengths, weaknesses,
        improvement_suggestions, and detailed_metrics.
    """
    # Build a lookup from question_id -> response
    response_map: Dict[int, Dict[str, Any]] = {}
    for r in responses:
        response_map[r.get("question_id", -1)] = r

    # Run single-call semantic LLM rubric evaluation across all answered questions
    answered_items = []
    for q in questions:
        q_id = q.get("id", 0)
        resp = response_map.get(q_id, {})
        ans = (resp.get("answer_text", "") or "").strip()
        if ans:
            answered_items.append({
                "question_id": q_id,
                "question": q.get("question", ""),
                "category": q.get("category", ""),
                "expected_keywords": q.get("expected_keywords", []),
                "answer_text": ans,
            })
    semantic_eval_map = _evaluate_answers_semantically(answered_items)

    per_question_metrics: List[Dict[str, Any]] = []
    tech_scores = []
    comm_scores = []
    conf_scores = []
    prof_scores = []

    for q in questions:
        q_id = q.get("id", 0)
        expected_kw = q.get("expected_keywords", [])
        time_limit = q.get("time_limit_seconds", 120)
        resp = response_map.get(q_id, {})

        answer_text = resp.get("answer_text", "") or ""
        is_answered = bool(answer_text.strip())
        duration = resp.get("duration_seconds", 0) or 0
        audio = bool(resp.get("audio_present", False))
        video = bool(resp.get("video_present", False))
        speech_data = resp.get("speech_analysis") or {}
        vision_data = resp.get("vision_analysis") or {}
        input_mode = resp.get("input_mode") or speech_data.get("input_mode") or ("spoken" if audio else "typed")

        if not is_answered:
            metric = {
                "question_id": q_id,
                "question_text": q.get("question", ""),
                "category": q.get("category", ""),
                "answered": False,
                "skipped": True,
                "input_mode": "skipped",
                "voice_available": False,
                "delivery_indicator": "Skipped",
                "attention_observation": "Question skipped",
                "technical_score": 0.0,
                "communication_score": 0.0,
                "confidence_score": 0.0,
                "professionalism_score": 0.0,
                "overall": 0.0,
                "evaluation_method": "skipped",
                "evaluation_summary": "Question was skipped.",
                "keyword_match_ratio": 0.0,
                "word_count": 0,
                "duration_seconds": 0,
                "rating": "Skipped",
            }
            per_question_metrics.append(metric)
            continue

        sem = semantic_eval_map.get(q_id)
        if sem:
            t_score = sem["technical_score"]
            c_score = round((sem["communication_score"] * 0.7) + (_score_communication_for_question(answer_text) * 0.3), 1)
            p_score = round((sem["professionalism_score"] * 0.7) + (_score_professionalism_for_question(duration, time_limit, answer_text) * 0.3), 1)
            eval_method = "semantic_ai"
            eval_summary = sem.get("reasoning") or "Evaluated semantically based on conceptual understanding and clarity."
        else:
            t_score = _score_technical_for_question(answer_text, expected_kw, q.get("question", ""))
            c_score = _score_communication_for_question(answer_text)
            p_score = _score_professionalism_for_question(duration, time_limit, answer_text)
            eval_method = "heuristic_fallback"
            eval_summary = "Evaluated on reasoning structure, explanation depth, and domain relevance."

        # Only score audio+video confidence when actually present; do not penalize typed text as 0 audio
        cn_score = _score_confidence_for_question(
            duration,
            time_limit,
            True if input_mode == "typed" else audio,
            video,
            answer_text,
        )

        # Incorporate speech & vision telemetry only when available (never fabricate missing audio)
        if speech_data.get("voice_available") and speech_data.get("clarity_score") is not None:
            c_score = round((c_score * 0.65) + (speech_data["clarity_score"] * 0.35), 1)
        if vision_data.get("behavioral_confidence_score") is not None:
            cn_score = round((cn_score * 0.5) + (vision_data["behavioral_confidence_score"] * 0.5), 1)

        q_overall = round(t_score * 0.30 + cn_score * 0.25 + c_score * 0.30 + p_score * 0.15, 1)

        metric = {
            "question_id": q_id,
            "question_text": q.get("question", ""),
            "category": q.get("category", ""),
            "answered": True,
            "skipped": False,
            "input_mode": input_mode,
            "voice_available": bool(speech_data.get("voice_available", False)),
            "delivery_indicator": speech_data.get("delivery_indicator", "Not Applicable"),
            "attention_observation": vision_data.get("attention_observation", "Insufficient visual data"),
            "technical_score": round(t_score, 1),
            "communication_score": round(c_score, 1),
            "confidence_score": round(cn_score, 1),
            "professionalism_score": round(p_score, 1),
            "overall": round(q_overall, 1),
            "evaluation_method": eval_method,
            "evaluation_summary": eval_summary,
            "keyword_match_ratio": round(_keyword_match_ratio(answer_text, expected_kw), 2),
            "word_count": _word_count(answer_text),
            "duration_seconds": duration,
            "rating": _rating_label(q_overall),
        }
        per_question_metrics.append(metric)
        tech_scores.append(t_score)
        comm_scores.append(c_score)
        conf_scores.append(cn_score)
        prof_scores.append(p_score)

    # Aggregate scores across answered questions only so skipped questions do not drag down averages
    n = len(tech_scores)
    avg_tech = round(sum(tech_scores) / n, 1) if n else 0.0
    avg_comm = round(sum(comm_scores) / n, 1) if n else 0.0
    avg_conf = round(sum(conf_scores) / n, 1) if n else 0.0
    avg_prof = round(sum(prof_scores) / n, 1) if n else 0.0

    # Weighted composite per the project rubric
    overall = round(
        avg_comm * 0.30 + avg_conf * 0.25 + avg_tech * 0.30 + avg_prof * 0.15,
        1
    )

    strengths = _generate_strengths(avg_tech, avg_comm, avg_conf, avg_prof, per_question_metrics)
    weaknesses = _generate_weaknesses(avg_tech, avg_comm, avg_conf, avg_prof, per_question_metrics)
    suggestions = _generate_improvement_suggestions(avg_tech, avg_comm, avg_conf, avg_prof)

    # Summarize spoken vs typed delivery without mixing unavailable voice metrics
    spoken_metrics = [
        r.get("speech_analysis") or {}
        for r in responses
        if (r.get("speech_analysis") or {}).get("voice_available") is True
    ]
    typed_count = sum(
        1 for r in responses
        if (r.get("speech_analysis") or {}).get("input_mode") == "typed"
    )
    if spoken_metrics:
        wpm_vals = [m["wpm"] for m in spoken_metrics if m.get("wpm") is not None]
        filler_vals = [m["filler_words_count"] for m in spoken_metrics if m.get("filler_words_count") is not None]
        vol_vals = [
            (m.get("acoustic_metrics") or {}).get("volume_consistency_pct")
            for m in spoken_metrics
            if (m.get("acoustic_metrics") or {}).get("volume_consistency_pct") is not None
        ]
        pause_vals = [
            int((m.get("acoustic_metrics") or {}).get("long_pause_count") or 0)
            for m in spoken_metrics
        ]
        voice_summary = {
            "status": "available",
            "spoken_answers_count": len(spoken_metrics),
            "typed_answers_count": typed_count,
            "avg_wpm": round(sum(wpm_vals) / len(wpm_vals), 1) if wpm_vals else None,
            "total_filler_words": sum(filler_vals) if filler_vals else 0,
            "avg_volume_consistency_pct": round(sum(vol_vals) / len(vol_vals), 1) if vol_vals else None,
            "total_long_pauses": sum(pause_vals),
            "delivery_indicator": spoken_metrics[-1].get("delivery_indicator", "Moderate delivery indicators"),
        }
    else:
        voice_summary = {
            "status": "not_applicable",
            "spoken_answers_count": 0,
            "typed_answers_count": typed_count,
            "avg_wpm": None,
            "total_filler_words": None,
            "avg_volume_consistency_pct": None,
            "total_long_pauses": None,
            "delivery_indicator": "Not Available",
            "message": "No spoken responses detected — all answers were submitted as text or without microphone speech.",
        }

    return {
        "communication_score": avg_comm,
        "confidence_score": avg_conf,
        "technical_score": avg_tech,
        "professionalism_score": avg_prof,
        "overall_score": overall,
        "strengths": strengths,
        "weaknesses": weaknesses,
        "improvement_suggestions": suggestions,
        "detailed_metrics": {
            "per_question": per_question_metrics,
            "total_questions": len(questions),
            "total_answered": sum(1 for m in per_question_metrics if m["answered"]),
            "overall_rating": _rating_label(overall),
            "voice_communication_summary": voice_summary,
            "proctoring_timeline": list(proctoring_events or []),
            "visual_attention_summary": dict(session_visual_summary or {}),
            "rubric_weights": {
                "communication": 0.30,
                "confidence": 0.25,
                "technical": 0.30,
                "professionalism": 0.15,
            },
            "practice_recommendations": [
                "Complete 2–3 timed mock interviews per week focusing on concise 90-second answers.",
                "Record and review your responses to reduce filler words and maintain steady eye contact.",
            ],
            "learning_resources": [
                "STAR Method Behavioral Interview Guide",
                "System Design & Core Fundamentals Flashcards",
                "Public Speaking & Vocal Pacing Exercises (120–150 WPM)",
            ],
        },
    }
