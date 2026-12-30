def test_generate_questions_endpoint(client):
    # 1. Register candidate
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "interview_candidate@smarthire.ai",
            "password": "Password123!",
            "full_name": "Interview Tester",
            "role": "candidate"
        }
    )
    token = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Test generate-questions API
    resp = client.post(
        "/api/v1/interviews/generate-questions",
        headers=headers,
        json={
            "interview_type": "technical",
            "difficulty": "mid",
            "domain": "Software Engineering",
            "num_questions": 4
        }
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "questions" in data
    assert len(data["questions"]) == 4
    for q in data["questions"]:
        assert "question" in q
        assert "expected_keywords" in q

def test_interview_session_workflow(client):
    # 1. Register candidate
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "workflow_candidate@smarthire.ai",
            "password": "Password123!",
            "full_name": "Workflow Tester",
            "role": "candidate"
        }
    )
    token = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create interview session
    create_resp = client.post(
        "/api/v1/interviews/sessions",
        headers=headers,
        json={
            "title": "Full Stack Engineer Mock Assessment",
            "interview_type": "technical",
            "difficulty": "mid"
        }
    )
    assert create_resp.status_code == 201
    session_data = create_resp.json()
    assert session_data["status"] == "pending"
    assert len(session_data["questions"]) >= 3
    session_id = session_data["id"]

    # 3. Start interview session
    start_resp = client.post(
        f"/api/v1/interviews/sessions/{session_id}/start",
        headers=headers
    )
    assert start_resp.status_code == 200
    assert start_resp.json()["status"] == "in_progress"

    # 4. Submit answer to question 1
    q1_id = session_data["questions"][0]["id"]
    ans_resp = client.post(
        f"/api/v1/interviews/sessions/{session_id}/answer",
        headers=headers,
        json={
            "question_id": q1_id,
            "answer_text": "In asynchronous programming, non-blocking I/O operations allow the event loop to continue processing other tasks concurrently.",
            "duration_seconds": 45,
            "audio_present": True,
            "video_present": True
        }
    )
    assert ans_resp.status_code == 200
    assert ans_resp.json()["responses_count"] == 1

    # 5. Complete session
    comp_resp = client.post(
        f"/api/v1/interviews/sessions/{session_id}/complete",
        headers=headers
    )
    assert comp_resp.status_code == 200
    completed_data = comp_resp.json()
    assert completed_data["status"] == "completed"
    assert completed_data["overall_score"] > 0
    assert len(completed_data["strengths"]) > 0

def test_resume_and_mock_interviews_are_independent(client, tmp_path):
    """Uploading an AI/ML resume must NOT bleed unrelated skills into a Backend Developer mock interview."""
    import io

    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "pipeline_candidate@smarthire.ai",
            "password": "Password123!",
            "full_name": "Pipeline Tester",
            "role": "candidate"
        }
    )
    token = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    resume_text = (
        "AI Engineer with experience in PyTorch, OpenCV, LangChain, Pinecone, and Computer Vision."
    )
    upload_resp = client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        files={"file": ("resume.txt", io.BytesIO(resume_text.encode("utf-8")), "text/plain")}
    )
    assert upload_resp.status_code == 201
    resume_id = upload_resp.json()["resume"]["id"]

    # Even when resume_id is passed, mock interviews ignore resume skills and stay role-scoped
    q_resp = client.post(
        "/api/v1/interviews/generate-questions",
        headers=headers,
        json={
            "interview_type": "technical",
            "difficulty": "mid",
            "domain": "Backend Developer",
            "resume_id": resume_id,
            "num_questions": 4,
        },
    )
    assert q_resp.status_code == 200
    assert q_resp.json()["skills_considered"] == []

    create_resp = client.post(
        "/api/v1/interviews/sessions",
        headers=headers,
        json={
            "title": "Backend Developer",
            "interview_type": "technical",
            "difficulty": "mid",
            "resume_id": resume_id
        }
    )
    assert create_resp.status_code == 201
    session_data = create_resp.json()
    questions = session_data["questions"]
    assert len(questions) >= 3

    all_text = " ".join(
        f"{q.get('question', '')} {q.get('category', '')}"
        for q in questions
    ).lower()
    for leaked_skill in ("pytorch", "opencv", "langchain", "pinecone", "computer vision"):
        assert leaked_skill not in all_text, f"Resume skill leaked into Backend Developer interview: {leaked_skill}"

    # Complete the session for end-to-end scoring verification
    session_id = session_data["id"]
    client.post(f"/api/v1/interviews/sessions/{session_id}/start", headers=headers)

    for q in questions[:2]:
        client.post(
            f"/api/v1/interviews/sessions/{session_id}/answer",
            headers=headers,
            json={
                "question_id": q["id"],
                "answer_text": "Python GIL prevents true multithreading for CPU-bound tasks. Use multiprocessing or asyncio for I/O-bound concurrency. Event loop handles non-blocking operations efficiently.",
                "duration_seconds": 60,
                "audio_present": True,
                "video_present": True
            }
        )

    comp_resp = client.post(
        f"/api/v1/interviews/sessions/{session_id}/complete",
        headers=headers
    )
    assert comp_resp.status_code == 200
    result = comp_resp.json()
    assert result["status"] == "completed"
    assert result["overall_score"] > 0
    assert result["communication_score"] > 0
    assert result["technical_score"] > 0
    assert result["confidence_score"] > 0
    assert result["professionalism_score"] > 0
    assert len(result["strengths"]) > 0
    assert len(result["weaknesses"]) > 0
    assert len(result["improvement_suggestions"]) > 0


def test_resume_based_interview_uses_uploaded_resume_and_requires_one(client):
    """Verify interview_source='resume_based' uses uploaded resume and returns 400 when missing."""
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "resume_mode_user@smarthire.ai",
            "password": "Password123!",
            "full_name": "Resume Mode Tester",
            "role": "candidate",
        },
    )
    headers = {"Authorization": f"Bearer {reg_resp.json()['access_token']}"}

    # Missing resume -> 400
    missing_resp = client.post(
        "/api/v1/interviews/sessions",
        headers=headers,
        json={
            "title": "Software Engineer",
            "interview_type": "technical",
            "difficulty": "mid",
            "interview_source": "resume_based",
        },
    )
    assert missing_resp.status_code == 400

    # Upload resume with OpenCV / PyTorch
    resume_text = "Skills: OpenCV, PyTorch, Python, FastAPI. Built real-time computer vision pipelines."
    up_resp = client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        files={"file": ("cv_resume.txt", resume_text.encode("utf-8"), "text/plain")},
    )
    assert up_resp.status_code == 201
    resume_id = up_resp.json()["resume"]["id"]

    # Explicit resume_based -> uses resume and stores interview_source
    create_resp = client.post(
        "/api/v1/interviews/sessions",
        headers=headers,
        json={
            "title": "Software Engineer",
            "interview_type": "technical",
            "difficulty": "mid",
            "interview_source": "resume_based",
            "resume_id": resume_id,
        },
    )
    assert create_resp.status_code == 201
    sess = create_resp.json()
    assert sess["detailed_metrics"]["interview_source"] == "resume_based"
    assert sess["detailed_metrics"]["resume_filename"] == "cv_resume.txt"
    q_text = " ".join(q.get("question", "") for q in sess["questions"]).lower()
    assert "opencv" in q_text or "pytorch" in q_text or "python" in q_text


def test_milestone3_speech_and_vision_analysis(client):
    """Verify Milestone 3 speech analysis, filler-word detection, vision telemetry, and feedback."""
    from app.services.speech_analyzer import analyze_speech
    from app.services.vision_analyzer import analyze_behavior

    speech = analyze_speech(
        "Um, basically I used Python and, like, FastAPI to build the API. It was actually very fast.",
        duration_seconds=10,
    )
    assert speech["filler_words_count"] >= 3
    assert "um" in speech["filler_words_detected"]
    assert speech["wpm"] > 0
    assert 0 <= speech["clarity_score"] <= 100

    vision = analyze_behavior(
        audio_present=True,
        video_present=True,
        eye_contact_pct=88.0,
        dominant_emotion="confident",
        hesitation_count=1,
    )
    assert vision["eye_contact_pct"] == 88.0
    assert vision["engagement_level"] == "Mostly facing the screen"
    assert vision["behavioral_confidence_score"] > 70
    assert vision["phone_detected_events"] == 0

    vision_with_phone = analyze_behavior(
        audio_present=True,
        video_present=True,
        eye_contact_pct=88.0,
        dominant_emotion="confident",
        hesitation_count=1,
        visual_metrics={"phone_detected_events": 2},
    )
    assert vision_with_phone["phone_detected_events"] == 2
    assert vision_with_phone["attention_observation"] == "Mobile phone detected in frame"
    assert vision_with_phone["behavioral_confidence_score"] < vision["behavioral_confidence_score"]

    # End-to-end API check with telemetry
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "m3_candidate@smarthire.ai",
            "password": "Password123!",
            "full_name": "M3 Tester",
            "role": "candidate",
        },
    )
    headers = {"Authorization": f"Bearer {reg_resp.json()['access_token']}"}
    sess = client.post(
        "/api/v1/interviews/sessions",
        headers=headers,
        json={"title": "Backend Engineer", "interview_type": "technical", "difficulty": "mid"},
    ).json()
    sid = sess["id"]
    client.post(f"/api/v1/interviews/sessions/{sid}/start", headers=headers)

    q_id = sess["questions"][0]["id"]
    client.post(
        f"/api/v1/interviews/sessions/{sid}/answer",
        headers=headers,
        json={
            "question_id": q_id,
            "answer_text": "I use async/await and connection pooling for scalable APIs.",
            "duration_seconds": 30,
            "audio_present": True,
            "video_present": True,
            "eye_contact_pct": 90.0,
            "dominant_emotion": "confident",
            "hesitation_count": 0,
        },
    )
    comp = client.post(f"/api/v1/interviews/sessions/{sid}/complete", headers=headers).json()
    assert comp["status"] == "completed"
    assert "practice_recommendations" in comp["detailed_metrics"]
    assert "learning_resources" in comp["detailed_metrics"]


def test_savable_report_and_reattempt_history(client):
    """Verify report downloads (HTML & JSON) and that reattempting archives prior attempts."""
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "history_candidate@smarthire.ai",
            "password": "Password123!",
            "full_name": "History Tester",
            "role": "candidate",
        },
    )
    headers = {"Authorization": f"Bearer {reg_resp.json()['access_token']}"}
    sess = client.post(
        "/api/v1/interviews/sessions",
        headers=headers,
        json={"title": "Frontend React Round", "interview_type": "technical", "difficulty": "mid"},
    ).json()
    sid = sess["id"]

    client.post(f"/api/v1/interviews/sessions/{sid}/start", headers=headers)
    q_id = sess["questions"][0]["id"]
    client.post(
        f"/api/v1/interviews/sessions/{sid}/answer",
        headers=headers,
        json={
            "question_id": q_id,
            "answer_text": "React memoization prevents unnecessary re-renders using useMemo and useCallback.",
            "duration_seconds": 35,
            "audio_present": True,
            "video_present": True,
        },
    )
    first_comp = client.post(
        f"/api/v1/interviews/sessions/{sid}/complete",
        headers=headers,
        json={
            "visual_attention_summary": {
                "observation": "Mobile phone detected in frame",
                "phone_detected_events": 1,
                "downward_gaze_events": 2,
                "tab_switch_count": 0,
            }
        },
    ).json()
    first_score = first_comp["overall_score"]
    assert first_score > 0

    # Download HTML and JSON reports
    html_rep = client.get(f"/api/v1/interviews/sessions/{sid}/report?format=html", headers=headers)
    assert html_rep.status_code == 200
    assert "SmartHire AI" in html_rep.text
    assert "Frontend React Round" in html_rep.text
    assert "<strong>Phone Detections:</strong> 1" in html_rep.text

    json_rep = client.get(f"/api/v1/interviews/sessions/{sid}/report?format=json", headers=headers)
    assert json_rep.status_code == 200
    assert json_rep.json()["scores"]["overall"] == first_score
    assert json_rep.json()["detailed_metrics"]["visual_attention_summary"]["phone_detected_events"] == 1

    # Reattempt should archive attempt #1 into attempt_history
    reattempt_resp = client.post(f"/api/v1/interviews/sessions/{sid}/reattempt", headers=headers)
    assert reattempt_resp.status_code == 200
    reset_data = reattempt_resp.json()
    assert reset_data["status"] == "pending"
    assert reset_data["overall_score"] == 0.0
    assert len(reset_data["attempt_history"]) == 1
    assert reset_data["attempt_history"][0]["attempt_number"] == 1
    assert reset_data["attempt_history"][0]["overall_score"] == first_score


def test_recruiter_portal_workflows(client):
    """Verify recruiter assigning sessions to candidates, viewing reports, and managing templates."""
    # Register candidate & recruiter
    cand_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "rec_cand@smarthire.ai",
            "password": "Password123!",
            "full_name": "Target Candidate",
            "role": "candidate",
        },
    ).json()
    cand_id = cand_reg["user"]["id"]

    rec_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "recruiter_tester@smarthire.ai",
            "password": "Password123!",
            "full_name": "Recruiter Tester",
            "role": "recruiter",
        },
    ).json()
    rec_headers = {"Authorization": f"Bearer {rec_reg['access_token']}"}

    # Create and delete template
    tmpl_resp = client.post(
        "/api/v1/interviews/templates",
        headers=rec_headers,
        json={
            "title": "Comprehensive Full Stack",
            "interview_type": "comprehensive",
            "difficulty": "senior",
            "domain": "Full Stack",
            "duration_minutes": 45,
        },
    )
    assert tmpl_resp.status_code == 201
    tmpl_id = tmpl_resp.json()["id"]

    # Assign interview session to candidate
    assign_resp = client.post(
        "/api/v1/interviews/sessions",
        headers=rec_headers,
        json={
            "title": "Assigned Senior React Round",
            "candidate_id": cand_id,
            "template_id": tmpl_id,
            "interview_type": "comprehensive",
            "difficulty": "senior",
        },
    )
    assert assign_resp.status_code == 201
    assigned = assign_resp.json()
    assert assigned["candidate_id"] == cand_id

    # Recruiter can access candidate's report
    rep_resp = client.get(f"/api/v1/interviews/sessions/{assigned['id']}/report?format=json", headers=rec_headers)
    assert rep_resp.status_code == 200
    assert rep_resp.json()["candidate_name"] == "Target Candidate"

    # Recruiter can delete template
    del_resp = client.delete(f"/api/v1/interviews/templates/{tmpl_id}", headers=rec_headers)
    assert del_resp.status_code == 200


def test_interview_type_modes_question_isolation_and_metrics():
    """Verify strict type-specific questions, conversational vs question-based modes, and distinct metrics."""
    from app.services.interview_generator import generate_interview_questions
    from app.services.scoring_engine import compute_session_scores

    tech_skills = ["Python", "Docker", "Kubernetes", "PostgreSQL"]

    # HR & Behavioral must be conversational and free of technical framework leaks
    hr_qs = generate_interview_questions("hr", "mid", "Product Team", skills=tech_skills, num_questions=5)
    assert len(hr_qs) == 5
    assert all(q["interview_mode"] == "conversational" for q in hr_qs)
    hr_text = " ".join(q["question"].lower() for q in hr_qs)
    for forbidden in ("python", "docker", "kubernetes", "postgresql", "gil", "sql"):
        assert forbidden not in hr_text

    beh_qs = generate_interview_questions("behavioral", "mid", "Engineering", skills=tech_skills, num_questions=5)
    assert len(beh_qs) == 5
    assert all(q["interview_mode"] == "conversational" for q in beh_qs)
    assert any("star" in q["category"].lower() for q in beh_qs)

    # Technical & Aptitude must be question-based
    tech_qs = generate_interview_questions("technical", "mid", "Backend", skills=tech_skills, num_questions=4)
    apt_qs = generate_interview_questions("aptitude", "mid", "Engineering", skills=tech_skills, num_questions=4)
    assert all(q["interview_mode"] == "question_based" for q in tech_qs)
    assert all(q["interview_mode"] == "question_based" for q in apt_qs)

    # Verify type-specific scoring weights, labels, and round metrics differ per interview type
    sample_resp = [{
        "question_id": 1,
        "answer_text": (
            "During a tight launch deadline, I was honest and transparent with stakeholders about the risk, "
            "listened with empathy to everyone's perspective, took full ownership and responsibility, "
            "and resolved the issue with fairness and integrity so the team succeeded."
        ),
        "duration_seconds": 65,
        "audio_present": True,
        "video_present": True,
    }]
    hr_scores = compute_session_scores(hr_qs[:2], sample_resp, interview_type="hr")
    beh_scores = compute_session_scores(beh_qs[:2], sample_resp, interview_type="behavioral")
    apt_scores = compute_session_scores(apt_qs[:2], sample_resp, interview_type="aptitude")
    tech_scores = compute_session_scores(tech_qs[:2], sample_resp, interview_type="technical")

    assert hr_scores["detailed_metrics"]["interview_mode"] == "conversational"
    assert hr_scores["detailed_metrics"]["rubric_weights"]["communication"] == 0.35
    assert hr_scores["detailed_metrics"]["dimension_labels"]["technical"] == "Ethics & Values Alignment"
    hr_pe = hr_scores["detailed_metrics"]["personality_ethics"]
    assert hr_pe["ethics_integrity_score"] >= 70
    assert hr_pe["empathy_eq_score"] >= 65
    assert hr_pe["accountability_ownership_score"] >= 65
    assert len(hr_pe["personality_traits"]) >= 2

    assert beh_scores["detailed_metrics"]["interview_mode"] == "conversational"
    assert any(m["label"] == "STAR Structure Coverage" for m in beh_scores["detailed_metrics"]["type_metrics"]["metrics"])
    assert beh_scores["detailed_metrics"]["personality_ethics"]["ethics_integrity_score"] >= 70

    assert apt_scores["detailed_metrics"]["interview_mode"] == "question_based"
    assert apt_scores["detailed_metrics"]["rubric_weights"]["technical"] == 0.50
    assert apt_scores["detailed_metrics"]["dimension_labels"]["technical"] == "Analytical Accuracy"
    assert apt_scores["detailed_metrics"]["personality_ethics"] is None

    assert tech_scores["detailed_metrics"]["interview_mode"] == "question_based"
    assert tech_scores["detailed_metrics"]["rubric_weights"]["technical"] == 0.45
    assert tech_scores["detailed_metrics"]["personality_ethics"] is None

