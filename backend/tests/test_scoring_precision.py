from app.services.interview_generator import generate_interview_questions
from app.services.scoring_engine import compute_session_scores
from app.services.speech_analyzer import analyze_speech


def test_dismissive_single_answer_scores_near_zero_across_all_types():
    """Verify 'nothing. it's all bad' on 1/5 questions never inflates to 20-41% even with webcam/mic active."""
    speech = analyze_speech("nothing. it's all bad", duration_seconds=15, input_mode="spoken", audio_present=True)
    assert speech["clarity_score"] < 35.0
    assert speech["delivery_indicator"] == "Insufficient evidence"

    for itype in ("hr", "behavioral", "technical", "aptitude"):
        qs = generate_interview_questions(itype, "mid", "Software Engineering", num_questions=5)
        resp = [{
            "question_id": 1,
            "answer_text": "nothing. it's all bad",
            "duration_seconds": 15,
            "audio_present": True,
            "video_present": True,
            "vision_analysis": {"behavioral_confidence_score": 85.0, "eye_contact_pct": 90.0},
            "speech_analysis": speech,
        }]
        res = compute_session_scores(qs, resp, interview_type=itype)
        assert res["overall_score"] < 10.0, f"{itype} inflated: {res['overall_score']}"
        assert res["confidence_score"] < 15.0, f"{itype} confidence inflated: {res['confidence_score']}"
        assert res["communication_score"] < 15.0, f"{itype} comm inflated: {res['communication_score']}"
        assert res["professionalism_score"] < 15.0, f"{itype} prof inflated: {res['professionalism_score']}"
        assert res["detailed_metrics"]["per_question"][0]["is_non_substantive"] is True
        assert res["detailed_metrics"]["scoring_breakdown"]["completion_rate_pct"] == 20.0
        assert res["detailed_metrics"]["scoring_breakdown"]["non_substantive_answers_count"] == 1

        pe = res["detailed_metrics"]["personality_ethics"]
        if itype in ("hr", "behavioral"):
            assert pe["ethics_integrity_score"] < 20.0
            assert pe["empathy_eq_score"] < 20.0
            assert "Collaborative Demeanor" not in pe["personality_traits"]
            assert "Ethically Aware" not in pe["personality_traits"]


def test_substantive_answers_score_fairly_and_scale_by_completion():
    """Verify strong answers stay high when complete and reflect completion coverage transparently."""
    qs = generate_interview_questions("behavioral", "mid", "Engineering", num_questions=4)
    strong_answer = (
        "During a critical release incident, the situation was tense because a deployment defect impacted users. "
        "My responsibility was to coordinate transparently with leadership and support the team. "
        "I honestly owned the oversight without blaming anyone, listened with empathy to teammates, fixed the issue, "
        "and added automated checks so the final outcome prevented repeat failures and preserved trust."
    )
    partial_resp = [{
        "question_id": 1,
        "answer_text": strong_answer,
        "duration_seconds": 65,
        "audio_present": True,
        "video_present": True,
    }]
    full_resp = [
        {**partial_resp[0], "question_id": q["id"]}
        for q in qs
    ]

    partial = compute_session_scores(qs, partial_resp, interview_type="behavioral")
    full = compute_session_scores(qs, full_resp, interview_type="behavioral")

    assert full["detailed_metrics"]["scoring_breakdown"]["completion_factor"] == 1.0
    assert full["overall_score"] == full["detailed_metrics"]["scoring_breakdown"]["answered_quality_score"]
    assert full["overall_score"] >= 65.0
    assert partial["detailed_metrics"]["scoring_breakdown"]["completion_factor"] == 0.4
    assert partial["overall_score"] < full["overall_score"]
    assert partial["detailed_metrics"]["scoring_breakdown"]["answered_quality_score"] >= 65.0
