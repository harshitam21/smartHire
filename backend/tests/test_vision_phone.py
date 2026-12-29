import json
from types import SimpleNamespace

from app.api.interviews import download_session_report
from app.models.user import UserRole
from app.services.vision_analyzer import analyze_behavior


def test_analyze_behavior_phone_detection_penalty_and_observation():
    baseline = analyze_behavior(
        audio_present=True,
        video_present=True,
        eye_contact_pct=88.0,
        dominant_emotion="confident",
        hesitation_count=1,
    )
    assert baseline["phone_detected_events"] == 0

    with_phone = analyze_behavior(
        audio_present=True,
        video_present=True,
        eye_contact_pct=88.0,
        dominant_emotion="confident",
        hesitation_count=1,
        visual_metrics={"phone_detected_events": 2},
    )
    assert with_phone["phone_detected_events"] == 2
    assert with_phone["attention_observation"] == "Mobile phone detected in frame"
    assert with_phone["behavioral_confidence_score"] < baseline["behavioral_confidence_score"]

    camera_off = analyze_behavior(
        audio_present=True,
        video_present=False,
        visual_metrics={"phone_detected_events": 3},
    )
    assert camera_off["phone_detected_events"] == 0


def test_download_session_report_includes_phone_detections():
    session_obj = SimpleNamespace(
        id=99,
        title="Backend Phone Check",
        candidate_id=7,
        interview_type="technical",
        difficulty="mid",
        status="completed",
        completed_at=None,
        overall_score=74.0,
        communication_score=80.0,
        confidence_score=65.0,
        technical_score=78.0,
        professionalism_score=75.0,
        strengths=["Clear explanation"],
        weaknesses=["Phone check observed"],
        improvement_suggestions=["Keep devices away during interviews"],
        detailed_metrics={
            "per_question": [],
            "voice_communication_summary": {"status": "unavailable"},
            "visual_attention_summary": {
                "observation": "Mobile phone detected in frame",
                "body_language_indicator": "Steady Engagement",
                "posture_stability_pct": 82.0,
                "screen_facing_pct": 76.0,
                "downward_gaze_events": 1,
                "phone_detected_events": 2,
                "face_visible_pct": 98.0,
                "tab_switch_count": 0,
            },
            "proctoring_timeline": [
                {
                    "type": "phone_detected",
                    "label": "Mobile phone detected",
                    "detail": "Mobile phone detected in camera frame (confidence 71%).",
                    "elapsed": "01:12",
                }
            ],
        },
        questions=[],
        responses=[],
        attempt_history=[],
    )
    candidate_user = SimpleNamespace(id=7, full_name="Alex Rivera", role=UserRole.CANDIDATE)

    class _QueryStub:
        def __init__(self, result):
            self._result = result

        def filter(self, *args, **kwargs):
            return self

        def first(self):
            return self._result

    class _DbStub:
        def query(self, model):
            if getattr(model, "__name__", "") == "InterviewSession":
                return _QueryStub(session_obj)
            return _QueryStub(candidate_user)

    db_stub = _DbStub()
    html_resp = download_session_report(99, format="html", current_user=candidate_user, db=db_stub)
    html_body = html_resp.body.decode("utf-8")
    assert "<strong>Phone Detections:</strong> 2" in html_body
    assert "Mobile phone detected" in html_body

    json_resp = download_session_report(99, format="json", current_user=candidate_user, db=db_stub)
    json_payload = json.loads(json_resp.body.decode("utf-8"))
    assert json_payload["detailed_metrics"]["visual_attention_summary"]["phone_detected_events"] == 2
