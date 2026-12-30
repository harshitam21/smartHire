import io

def test_resume_upload_and_skill_extraction(client):
    # 1. Register candidate
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "resume_user@smarthire.ai",
            "password": "Password123!",
            "full_name": "Resume Developer",
            "role": "candidate"
        }
    )
    token = reg_resp.json()["access_token"]

    # 2. Upload sample resume file
    resume_content = """
    John Doe - Full Stack Developer
    Email: john@example.com | Phone: 555-1234
    
    Professional Summary:
    Results-driven Software Engineer with 4 years of experience specializing in Python, FastAPI, React, and PostgreSQL.
    Proficient in Docker, AWS, Git, CI/CD, and Microservices architecture.
    
    Education:
    Bachelor of Technology in Computer Science & Engineering (2020 - 2024)
    
    Experience:
    Software Engineer at Tech Corp (2022 - Present)
    - Developed REST APIs with FastAPI and PostgreSQL
    - Built responsive frontend with React and Tailwind CSS
    - Deployed containerized applications using Docker and Kubernetes
    
    Core Skills:
    Python, JavaScript, TypeScript, React, FastAPI, PostgreSQL, Docker, Kubernetes, AWS, Git, Machine Learning, System Design
    """
    
    file_bytes = resume_content.encode("utf-8")
    files = {
        "file": ("resume_john_doe.txt", io.BytesIO(file_bytes), "text/plain")
    }

    upload_resp = client.post(
        "/api/v1/resumes/upload",
        headers={"Authorization": f"Bearer {token}"},
        files=files
    )
    assert upload_resp.status_code == 201
    data = upload_resp.json()
    assert data["message"] == "Resume uploaded and skills extracted successfully"
    resume = data["resume"]
    assert resume["filename"] == "resume_john_doe.txt"
    assert "Python" in resume["skills"]
    assert "FastAPI" in resume["skills"]
    assert "React" in resume["skills"]
    assert "PostgreSQL" in resume["skills"]
    assert resume["experience_years"] >= 4.0
    assert len(resume["education"]) > 0

    resume_id = resume["id"]

    # 3. List resumes
    list_resp = client.get(
        "/api/v1/resumes/",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert list_resp.status_code == 200
    resumes = list_resp.json()
    assert len(resumes) >= 1

    # 4. Get specific resume skills & verify re-parse endpoint
    skills_resp = client.get(
        f"/api/v1/resumes/{resume_id}/skills",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert skills_resp.status_code == 200
    skills_data = skills_resp.json()
    assert "Python" in skills_data["skills"]
    assert "FastAPI" in skills_data["skills"]

    reparse_resp = client.post(
        f"/api/v1/resumes/{resume_id}/reparse",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert reparse_resp.status_code == 200
    assert "Python" in reparse_resp.json()["skills"]

    # 5. Delete resume
    del_resp = client.delete(
        f"/api/v1/resumes/{resume_id}",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert del_resp.status_code == 200


def test_section_aware_docx_and_overlap_parsing(tmp_path):
    """Verify DOCX extraction, custom skill harvesting, interval merging, and education scoping."""
    import zipfile
    from app.services.resume_parser import _fallback_parse_resume, parse_resume

    # Create a minimal valid .docx resume archive
    docx_path = tmp_path / "candidate_resume.docx"
    doc_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        '<w:body>'
        '<w:p><w:r><w:t>Jane Smith</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>Skills: Python, FastAPI, LiveKit, MediaPipe, Supabase</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>Experience</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>Backend Engineer at Acme Corp (Jan 2021 - Jan 2023)</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>Software Engineer at Beta Labs (Jul 2022 - Jan 2024)</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>Education</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>B.Tech in Computer Science &amp; Engineering, Indian Institute of Technology (2017 - 2021)</w:t></w:r></w:p>'
        '</w:body>'
        '</w:document>'
    )
    with zipfile.ZipFile(docx_path, "w") as zf:
        zf.writestr("word/document.xml", doc_xml)

    # Disable Gemini call cleanly by exercising fallback + DOCX extraction directly
    raw = parse_resume(str(docx_path))["raw_text"]
    assert "LiveKit" in raw
    parsed = _fallback_parse_resume(raw)

    # Overlapping ranges (Jan 2021-Jan 2023 + Jul 2022-Jan 2024) merge to 3.0 years (no education bleed)
    assert 2.9 <= parsed["experience_years"] <= 3.3
    assert "LiveKit" in parsed["skills"]
    assert "MediaPipe" in parsed["skills"]
    assert "Supabase" in parsed["skills"]
    assert any(d.get("company") == "Acme Corp" for d in parsed["experience_details"])
    assert len(parsed["education"]) == 1
    assert parsed["education"][0]["year"] == "2021"
    assert "Indian Institute of Technology" in (parsed["education"][0].get("institution") or "")


def test_mm_yyyy_comma_company_parenthesized_skills_and_multiline_edu():
    """Verify MM/YYYY spans, comma-separated roles/companies, unwrapped skill lists, and multi-line education."""
    from app.services.resume_parser import _fallback_parse_resume

    text = (
        "TECHNICAL SKILLS\n"
        "AI & ML: Python, Time-Series Forecasting (XGBoost, ARIMA, LightGBM, LSTM/GRU), Problem Solving, System Design\n"
        "EXPERIENCE\n"
        "Web Developer Intern, Centre for Development of Advanced Computing (C-DAC), Noida   07/2026 – 09/2026\n"
        "• Built healthcare inventory dashboards with React.\n"
        "AI Engineer Intern, EnxtAI, New Delhi   01/2026 – 02/2026\n"
        "• Orchestrated LLM retrieval pipelines with FastAPI.\n"
        "EDUCATION\n"
        "B.Tech, Artificial Intelligence and Data Science, Vivekananda Institute of Professional Studies,\n"
        "Delhi   08/2023 – Present\n"
    )
    parsed = _fallback_parse_resume(text)
    assert 0.3 <= parsed["experience_years"] <= 0.5
    assert "XGBoost" in parsed["skills"] and "LSTM" in parsed["skills"] and "GRU" in parsed["skills"]
    assert all("(" not in s and ")" not in s for s in parsed["skills"])
    assert "Problem Solving" not in parsed["technologies"]
    assert "System Design" not in parsed["technologies"]
    assert parsed["experience_details"][0]["company"] == "Centre for Development of Advanced Computing (C-DAC)"
    assert parsed["experience_details"][0]["highlights"] == ["Built healthcare inventory dashboards with React."]
    assert parsed["experience_details"][1]["company"] == "EnxtAI"
    assert parsed["education"][0]["year"] == "2023 – Present"
    assert parsed["education"][0]["institution"] == "Vivekananda Institute of Professional Studies"


def test_no_cdac_c_false_positive_or_prose_skill_bleed():
    """Verify 'C-DAC' never extracts 'C', prose adjectives aren't skills, and LLM output isn't polluted."""
    from app.services.resume_parser import _fallback_parse_resume, _normalize_gemini_result

    text = (
        "TECHNICAL SKILLS\n"
        "Languages & Frameworks: Python, FastAPI, React, PyTorch\n"
        "Fabric Classification (floral, striped, plaid imagery)\n"
        "EXPERIENCE\n"
        "Web Developer Intern, Centre for Development of Advanced Computing (C-DAC), Noida   07/2026 – 09/2026\n"
        "• Built dashboards with React.\n"
    )
    fallback = _fallback_parse_resume(text)
    assert "C" not in fallback["skills"]
    assert "C" not in fallback["technologies"]
    for noise in ("floral", "striped", "plaid", "imagery"):
        assert noise not in [s.lower() for s in fallback["skills"]]

    clean_llm = {
        "skills": ["Python", "FastAPI", "React", "PyTorch", "Computer Vision", "RAG", "floral"],
        "technologies": ["Python", "FastAPI", "React", "PyTorch", "Computer Vision", "Machine Learning"],
        "experience_years": 0.2,
        "experience_details": [],
        "education": [],
        "summary": "Backend and AI intern building React and FastAPI systems.",
    }
    normalized = _normalize_gemini_result(clean_llm, fallback)
    assert "C" not in normalized["skills"]
    assert "floral" not in [s.lower() for s in normalized["skills"]]
    # Concepts belong in Core Competencies (skills), not Technologies
    assert "Computer Vision" not in normalized["technologies"]
    assert "Machine Learning" not in normalized["technologies"]
    assert "Computer Vision" in normalized["skills"]
    assert "PyTorch" in normalized["technologies"]


