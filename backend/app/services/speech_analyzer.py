"""
SmartHire AI — Speech & Acoustic Communication Analysis Service
Analyzes candidate spoken responses using real acoustic telemetry (volume consistency,
pitch variation, pauses, silence ratio) combined with transcript fluency (WPM, filler words).
Explicitly separates typed responses from spoken responses so typed answers never
receive fabricated tone or voice-confidence scores.
"""

import re
from typing import Dict, Any, Optional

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


def _text_structure_score(text: str) -> float:
    """Evaluate written text clarity & structure without assuming spoken audio."""
    words = text.split() if text else []
    wc = len(words)
    if wc == 0:
        return 0.0
    sentences = [s.strip() for s in re.split(r"[.!?]+", text) if s.strip()]
    sc = len(sentences)
    avg_sl = wc / sc if sc else wc

    score = 100.0
    if avg_sl < 5 or avg_sl > 38:
        score -= 18.0
    if sc < 2 and wc > 20:
        score -= 10.0
    if wc < 15:
        score *= wc / 15.0
    return max(0.0, min(100.0, round(score, 1)))


def analyze_speech(
    transcript_text: str,
    duration_seconds: int = 0,
    input_mode: str = "spoken",
    audio_present: bool = True,
    acoustic_metrics: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Analyze candidate communication delivery.
    When input_mode == 'typed' or no spoken audio was detected, returns explicit
    not_applicable metadata rather than fake tone/voice scores.
    """
    text = (transcript_text or "").strip()
    words = text.split() if text else []
    word_count = len(words)
    sentences = [s.strip() for s in re.split(r"[.!?]+", text) if s.strip()]
    sentence_count = len(sentences)
    avg_sentence_len = round(word_count / sentence_count, 1) if sentence_count > 0 else 0.0

    acoustic = acoustic_metrics or {}
    speaking_duration = float(acoustic.get("speaking_duration_seconds") or 0)
    speech_detected = bool(audio_present and (speaking_duration > 0.4 or input_mode in ("spoken", "mixed")))

    if input_mode == "typed" or not speech_detected:
        text_clarity = _text_structure_score(text)
        return {
            "input_mode": "typed",
            "status": "not_applicable",
            "voice_available": False,
            "tone_analysis": None,
            "communication_delivery": None,
            "delivery_indicator": "Not Applicable (Typed Response)",
            "message": "No tone and communication detected — this answer was submitted as text. Voice-based communication analysis is unavailable.",
            "word_count": word_count,
            "sentence_count": sentence_count,
            "avg_sentence_length": avg_sentence_len,
            "wpm": None,
            "pace_rating": None,
            "filler_words_count": None,
            "filler_words_detected": {},
            "filler_ratio": None,
            "clarity_score": text_clarity,
            "voice_delivery_score": None,
            "acoustic_metrics": None,
        }

    # Spoken / mixed response with actual recorded speech
    # Use hangover-smoothed active speaking duration (matching frontend live WPM calculation)
    effective_duration = speaking_duration if speaking_duration >= 2.0 else float(duration_seconds or 0)
    spoken_wc = int(acoustic.get("spoken_word_count") or word_count)
    if effective_duration >= 2.0 and spoken_wc >= 4:
        wpm = round((spoken_wc / effective_duration) * 60, 1)
    else:
        wpm = 0.0

    if wpm == 0:
        pace_rating = "insufficient_data"
    elif 110 <= wpm <= 165:
        pace_rating = "optimal"
    elif wpm < 110:
        pace_rating = "slow"
    else:
        pace_rating = "fast"

    filler_info = detect_filler_words(text)
    filler_ratio = round((filler_info["total_count"] / spoken_wc), 3) if spoken_wc > 0 else 0.0

    vol_consistency = acoustic.get("volume_consistency_pct")
    pitch_variation = acoustic.get("pitch_variation_hz")
    long_pauses = int(acoustic.get("long_pause_count") or 0)
    silence_ratio = acoustic.get("silence_ratio_pct")
    avg_vol_db = acoustic.get("avg_volume_db")

    clarity_score = 100.0
    if spoken_wc == 0 and speaking_duration < 1.0:
        clarity_score = 0.0
    else:
        clarity_score -= min(filler_info["total_count"] * 4.5, 25.0)
        if avg_sentence_len > 0 and (avg_sentence_len < 5 or avg_sentence_len > 38):
            clarity_score -= 15.0
        if pace_rating in ("slow", "fast"):
            clarity_score -= 10.0
        if long_pauses > 2:
            clarity_score -= min((long_pauses - 2) * 5.0, 18.0)
        if vol_consistency is not None and float(vol_consistency) < 50:
            clarity_score -= 10.0
        # Prevent 1-11 word utterances from receiving inflated 85-100% clarity scores
        if spoken_wc < 12:
            clarity_score *= max(0.0, spoken_wc / 12.0)
        clarity_score = max(0.0, min(100.0, round(clarity_score, 1)))

    # Observable delivery classification (no emotional claims)
    if spoken_wc < 8 and speaking_duration < 4.0:
        delivery_indicator = "Insufficient evidence"
    elif vol_consistency is not None and float(vol_consistency) < 45:
        delivery_indicator = "Inconsistent vocal delivery"
    elif long_pauses >= 4 or filler_ratio >= 0.08 or clarity_score < 55:
        delivery_indicator = "Hesitant delivery indicators"
    elif clarity_score >= 78 and long_pauses <= 2:
        delivery_indicator = "Strong delivery indicators"
    else:
        delivery_indicator = "Moderate delivery indicators"

    return {
        "input_mode": input_mode,
        "status": "analyzed",
        "voice_available": True,
        "delivery_indicator": delivery_indicator,
        "message": "Voice delivery and acoustic metrics computed from spoken response.",
        "word_count": word_count,
        "sentence_count": sentence_count,
        "avg_sentence_length": avg_sentence_len,
        "wpm": wpm if wpm > 0 else None,
        "pace_rating": pace_rating,
        "filler_words_count": filler_info["total_count"],
        "filler_words_detected": filler_info["detected"],
        "filler_ratio": filler_ratio,
        "clarity_score": clarity_score,
        "voice_delivery_score": clarity_score,
        "tone_analysis": {
            "delivery_indicator": delivery_indicator,
            "pace_wpm": wpm if wpm > 0 else None,
            "pace_rating": pace_rating,
            "long_pause_count": long_pauses,
            "volume_consistency_pct": vol_consistency,
            "pitch_variation_hz": pitch_variation,
            "silence_ratio_pct": silence_ratio,
            "avg_volume_db": avg_vol_db,
        },
        "acoustic_metrics": {
            "speaking_duration_seconds": round(speaking_duration, 1),
            "avg_volume_db": avg_vol_db,
            "volume_consistency_pct": vol_consistency,
            "pitch_variation_hz": pitch_variation,
            "long_pause_count": long_pauses,
            "silence_ratio_pct": silence_ratio,
        },
    }
