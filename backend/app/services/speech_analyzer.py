"""
SmartHire AI — Speech-to-Text & Communication Analysis Service (Milestone 3)
Analyzes candidate transcripts for filler words, speaking pace (WPM),
grammar/clarity heuristics, and overall communication quality.
"""

import re
from typing import Dict, Any, List

FILLER_WORDS = [
    "um", "uh", "er", "ah", "like", "basically", "actually",
    "you know", "i mean", "sort of", "kind of", "literally", "right", "so yeah"
]


def detect_filler_words(text: str) -> Dict[str, Any]:
    """Detect and count filler words/phrases in a transcript."""
    if not text or not text.strip():
        return {"total_count": 0, "detected": {}}

    lowered = text.lower()
    detected: Dict[str, int] = {}
    total = 0

    for fw in FILLER_WORDS:
        pattern = r"\b" + re.escape(fw) + r"\b"
        matches = len(re.findall(pattern, lowered))
        if matches > 0:
            detected[fw] = matches
            total += matches

    return {"total_count": total, "detected": detected}


def analyze_speech(transcript_text: str, duration_seconds: int = 0) -> Dict[str, Any]:
    """
    Perform communication analysis on a candidate's spoken/typed transcript.
    Returns filler-word stats, speaking pace (WPM), grammar/clarity score, and pace rating.
    """
    text = (transcript_text or "").strip()
    words = text.split() if text else []
    word_count = len(words)

    # Speaking pace (WPM)
    if duration_seconds > 0 and word_count > 0:
        wpm = round((word_count / duration_seconds) * 60, 1)
    else:
        wpm = 0.0

    if wpm == 0:
        pace_rating = "no_speech"
    elif 110 <= wpm <= 160:
        pace_rating = "optimal"
    elif wpm < 110:
        pace_rating = "slow"
    else:
        pace_rating = "fast"

    # Filler words
    filler_info = detect_filler_words(text)
    filler_ratio = round((filler_info["total_count"] / word_count), 3) if word_count > 0 else 0.0

    # Grammar & clarity heuristics
    sentences = [s.strip() for s in re.split(r"[.!?]+", text) if s.strip()]
    sentence_count = len(sentences)
    avg_sentence_len = round(word_count / sentence_count, 1) if sentence_count > 0 else 0.0

    clarity_score = 100.0
    if word_count == 0:
        clarity_score = 0.0
    else:
        # Penalize excessive filler words
        clarity_score -= min(filler_info["total_count"] * 5.0, 30.0)
        # Penalize very short or run-on sentences
        if avg_sentence_len < 6 or avg_sentence_len > 35:
            clarity_score -= 15.0
        # Penalize if pace is far from optimal
        if pace_rating in ("slow", "fast"):
            clarity_score -= 10.0
        clarity_score = max(0.0, min(100.0, round(clarity_score, 1)))

    return {
        "word_count": word_count,
        "sentence_count": sentence_count,
        "avg_sentence_length": avg_sentence_len,
        "wpm": wpm,
        "pace_rating": pace_rating,
        "filler_words_count": filler_info["total_count"],
        "filler_words_detected": filler_info["detected"],
        "filler_ratio": filler_ratio,
        "clarity_score": clarity_score,
    }
