"""
SmartHire AI — Visual Attention & Delivery Signal Analyzer
Processes measurable eye-gaze, head-centering, face-visibility, and audio delivery signals
using neutral, evidence-based observations without fabricating missing data or inferring cheating.
"""

from typing import Dict, Any, Optional


def analyze_behavior(
    audio_present: bool = False,
    video_present: bool = False,
    eye_contact_pct: Optional[float] = None,
    dominant_emotion: Optional[str] = None,
    hesitation_count: Optional[int] = None,
    input_mode: str = "spoken",
    visual_metrics: Optional[Dict[str, Any]] = None,
    acoustic_metrics: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Evaluate observable visual attention and vocal delivery signals.
    Returns explicit unavailable metadata when camera or spoken audio is absent.
    """
    vm = visual_metrics or {}
    am = acoustic_metrics or {}

    if not video_present:
        eye_contact = None
        face_visible_pct = None
        multiple_faces = False
        prolonged_offscreen = 0
        phone_detected_events = 0
        tracking_confidence = "Unavailable"
        observation = "Insufficient visual data"
        engagement = "Unavailable (Camera Not Active)"
    else:
        eye_contact = (
            round(max(0.0, min(100.0, float(eye_contact_pct))), 1)
            if eye_contact_pct is not None
            else None
        )
        face_visible_pct = vm.get("face_visible_pct")
        if face_visible_pct is not None:
            face_visible_pct = round(max(0.0, min(100.0, float(face_visible_pct))), 1)
        posture_stability = vm.get("posture_stability_pct")
        if posture_stability is not None:
            posture_stability = round(max(0.0, min(100.0, float(posture_stability))), 1)
        downward_gaze_events = int(vm.get("downward_gaze_events", 0) or 0)
        phone_detected_events = int(vm.get("phone_detected_events", 0) or 0)
        body_language_indicator = str(vm.get("body_language_indicator") or "").strip() or (
            "Poised & Engaged" if (posture_stability or 0) >= 82 and downward_gaze_events <= 1
            else "Frequent Downward Gaze" if downward_gaze_events >= 2
            else "Steady Engagement" if (posture_stability or 0) >= 65
            else "Restless / Unsteady Posture"
        )
        multiple_faces = bool(vm.get("multiple_faces_detected", False))
        prolonged_offscreen = int(vm.get("prolonged_offscreen_count", 0) or 0)
        sample_count = int(vm.get("sample_count", 0) or 0)

        tracking_confidence = (
            "High" if sample_count >= 12 else "Moderate" if sample_count >= 4 else "Low"
        )

        # Neutral, non-accusatory attention observation
        if multiple_faces:
            observation = "Multiple faces detected"
        elif phone_detected_events > 0:
            observation = "Mobile phone detected in frame"
        elif face_visible_pct is not None and face_visible_pct < 60:
            observation = "Face temporarily not visible"
        elif downward_gaze_events >= 2:
            observation = "Repeated downward gaze (possible off-screen reading)"
        elif prolonged_offscreen >= 2:
            observation = "Prolonged off-screen gaze"
        elif eye_contact is not None and eye_contact < 60:
            observation = "Frequent gaze shifts"
        elif eye_contact is not None:
            observation = "Mostly facing the screen"
        else:
            observation = "Insufficient visual data"

        if eye_contact is None:
            engagement = "Insufficient visual data"
        elif eye_contact >= 75 and not multiple_faces and downward_gaze_events <= 1:
            engagement = "Mostly facing the screen"
        elif eye_contact >= 50:
            engagement = "Moderate screen attention"
        else:
            engagement = "Frequent off-screen gaze shifts"

    hesitations = max(0, int(hesitation_count or 0))
    speaking_dur = float(am.get("speaking_duration_seconds") or 0)
    spoken_available = bool(audio_present and (input_mode in ("spoken", "mixed") or speaking_dur > 0.4))

    # Voice delivery confidence is ONLY computed when spoken audio exists
    if not spoken_available:
        voice_confidence_score: Optional[float] = None
        voice_confidence_message = "Voice confidence analysis unavailable — no spoken response detected."
    else:
        v_score = 70.0
        vol_consistency = am.get("volume_consistency_pct")
        long_pauses = int(am.get("long_pause_count") or 0)
        if vol_consistency is not None:
            v_score = 40.0 + (float(vol_consistency) * 0.5)
        v_score -= min(hesitations * 4.0, 20.0)
        v_score -= min(long_pauses * 5.0, 20.0)
        if speaking_dur >= 8.0:
            v_score += 10.0
        voice_confidence_score = round(max(0.0, min(100.0, v_score)), 1)
        voice_confidence_message = "Derived from measurable vocal stability, pause frequency, and hesitation count."

    # Visual body-language confidence blends true screen eye-contact with head posture & downward gaze / phone penalties
    visual_confidence: Optional[float] = None
    if video_present and eye_contact is not None:
        p_val = float(vm.get("posture_stability_pct") or eye_contact)
        down_cnt = int(vm.get("downward_gaze_events", 0) or 0)
        phone_cnt = int(vm.get("phone_detected_events", 0) or 0)
        visual_confidence = round(
            max(
                0.0,
                min(
                    100.0,
                    (eye_contact * 0.55)
                    + (p_val * 0.45)
                    - min(down_cnt * 7.0, 25.0)
                    - min(phone_cnt * 12.0, 30.0),
                ),
            ),
            1,
        )

    # Overall observable delivery/confidence score for session aggregation (without faking absent signals)
    components = []
    if visual_confidence is not None:
        components.append((visual_confidence, 0.50 if voice_confidence_score is not None else 1.0))
    if voice_confidence_score is not None:
        components.append((voice_confidence_score, 0.50 if visual_confidence is not None else 1.0))

    if components:
        weight_sum = sum(w for _, w in components)
        behavioral_score: Optional[float] = round(
            sum(val * (w / weight_sum) for val, w in components), 1
        )
    else:
        behavioral_score = None

    return {
        "video_present": video_present,
        "audio_present": spoken_available,
        "input_mode": input_mode,
        "eye_contact_pct": eye_contact,
        "face_visible_pct": face_visible_pct,
        "posture_stability_pct": vm.get("posture_stability_pct") if video_present else None,
        "downward_gaze_events": int(vm.get("downward_gaze_events", 0) or 0) if video_present else 0,
        "phone_detected_events": phone_detected_events if video_present else 0,
        "body_language_indicator": (vm.get("body_language_indicator") or body_language_indicator) if video_present else "Unavailable",
        "multiple_faces_detected": multiple_faces,
        "prolonged_offscreen_count": prolonged_offscreen,
        "tracking_confidence": tracking_confidence,
        "attention_observation": observation,
        "dominant_emotion": (dominant_emotion or "neutral").lower() if video_present else "unavailable",
        "engagement_level": engagement,
        "hesitation_count": hesitations if spoken_available else None,
        "voice_confidence_score": voice_confidence_score,
        "voice_confidence_message": voice_confidence_message,
        "behavioral_confidence_score": behavioral_score,
    }
