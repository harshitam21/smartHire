"""
SmartHire AI — Emotion Detection & Eye-Contact Monitoring Service (Milestone 3)
Aggregates real-time webcam/audio behavioral telemetry from interview sessions.
"""

from typing import Dict, Any, Optional


def analyze_behavior(
    audio_present: bool = False,
    video_present: bool = False,
    eye_contact_pct: Optional[float] = None,
    dominant_emotion: Optional[str] = None,
    hesitation_count: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Evaluate confidence, attention, and engagement from session AV telemetry.
    """
    if not video_present:
        eye_contact = 0.0
        emotion = "unavailable"
        engagement = "Low (Camera Off)"
    else:
        eye_contact = round(max(0.0, min(100.0, eye_contact_pct if eye_contact_pct is not None else 85.0)), 1)
        emotion = (dominant_emotion or "focused").lower()
        if eye_contact >= 75 and emotion in ("confident", "focused", "engaged", "happy", "neutral"):
            engagement = "High / Attentive"
        elif eye_contact >= 50:
            engagement = "Moderate"
        else:
            engagement = "Low / Distracted"

    hesitations = max(0, hesitation_count or 0)

    # Compute behavioral confidence score (0-100)
    score = 0.0
    if video_present:
        score += (eye_contact * 0.5)  # up to 50 pts
    if audio_present:
        score += 25.0  # up to 25 pts
    if emotion in ("confident", "focused", "engaged", "happy"):
        score += 25.0
    elif emotion == "neutral":
        score += 18.0
    elif emotion in ("nervous", "anxious", "sad"):
        score += 10.0

    score -= min(hesitations * 4.0, 20.0)
    score = round(max(0.0, min(100.0, score)), 1)

    return {
        "video_present": video_present,
        "audio_present": audio_present,
        "eye_contact_pct": eye_contact,
        "dominant_emotion": emotion,
        "engagement_level": engagement,
        "hesitation_count": hesitations,
        "behavioral_confidence_score": score,
    }
