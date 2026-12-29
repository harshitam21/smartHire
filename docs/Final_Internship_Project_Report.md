# SmartHire AI — Final Internship Project Report

**Author:** Harshita Manocha  
**Repository:** https://github.com/harshitam21/smartHire  
**Date:** December 30, 2026  
**Verification:** 26/26 Backend Pytest Passed • Frontend `oxlint` 0 Errors • `tsc -b && vite build` Passed

---

## 1. Executive Summary
SmartHire AI is a full-stack, AI-powered mock interview, resume intelligence, and multimodal candidate assessment platform supporting **Candidate**, **Recruiter**, and **Admin** roles.

| Metric | Value |
| :--- | :--- |
| Backend Python Modules (`backend/app/`) | 30 files |
| Frontend Modules (`frontend/src/`) | 44 `.tsx` + 7 `.ts` files |
| FastAPI Routes | 39 endpoints across 5 routers |
| Automated Tests | 26 passed / 0 failed (8 pytest files against PostgreSQL) |
| Database | PostgreSQL 16 (zero SQLite dependencies) |

## 2. Role-Wise Completed Features
- **Candidate Portal:** Google OAuth & email auth, dashboard & rubric breakdown, hybrid AI resume upload (PDF/DOCX/TXT/MD) + Re-analyze button, 5-step pre-flight system checks (Speaker/Camera/Mic/Network/Fullscreen), Live Interview Room (voice + video + eye-tracking + phone detection + proctoring warnings + recording), attempt history, and HTML/JSON/Print-PDF reports.
- **Recruiter Portal:** Analytics dashboard, searchable session queue, Candidate Directory with skill search, side-by-side comparison (up to 4 candidates), session assignment modal, and reusable Template Manager.
- **Admin Portal:** Platform telemetry dashboard, AuditLog table, User & Role Management (search/filter/toggle active/delete), and **PostgreSQL-persisted System Settings** (`PUT /api/v1/admin/settings` with strict 100% weight validation).

## 3. Core AI/ML Innovations
1. **Hybrid Resume Parser:** Layout-aware PDF (`pypdf`), DOCX XML extraction, Gemini 2.5 Flash (+ Flash-Lite multimodal PDF fallback), Groq fallback, and section-aware deterministic parsing (unwraps parenthesized skills, merges `MM/YYYY` overlapping dates, extracts comma-separated companies & bullet highlights, parses multi-line education).
2. **Mode-Aware Interviewing & Ethics Profiling:** Question-based rounds (`technical`, `aptitude`) pair structured questions with declarative LLM evaluation (no follow-ups). Conversational rounds (`hr`, `behavioral`) run empathetic 1-on-1 dialogue with follow-up prompts probing **personality, EQ, accountability, and workplace ethics**.
3. **Real-Time Vision & Proctoring:** Decoupled MediaPipe `FaceLandmarker` (iris ratios, yaw/pitch, blink suppression, 3-frame smoothing) and `ObjectDetector` (phone detection every 1.5s) with GPU→CPU fallback and 3-warning fullscreen/tab-switch locks.
4. **Substance-Gated & Completion-Scaled Scoring:** Zero-dilution LLM verdicts, length-gated heuristics and vocal clarity, `confidence = raw_cn × substance_factor`, zero-floor personality/ethics profiling, and `Overall = AnswerQuality × (0.20 + 0.80 × Answered / Total)`.
   - Benchmark (`"nothing. it's all bad"`, 1/5 answered, cam + mic on): HR `35.8% → 2.9%`, Behavioral `33.4% → 0.3%`, Technical `22.8% → 0.1%`, Aptitude `20.8% → 0.1%`, Speech Clarity `88.0% → 25.0%`.
5. **Multi-Layer Guardrails:** Prompt-injection & abuse detection, secret/PII redaction pre-LLM, `<candidate_response>` fencing, output sanitization, strict type isolation, session ownership checks (`403`), upload filename sanitization & magic-byte validation, HTTP security headers, and auth rate limiting.

## 4. Verification Summary
- `pytest tests/ -v` (PostgreSQL `smarthire_test`): **26 passed / 0 failed** across `test_auth.py`, `test_admin_settings.py`, `test_guardrails.py`, `test_interviews.py`, `test_resumes.py`, `test_scoring_precision.py`, `test_security.py`, and `test_vision_phone.py`.
- Frontend `npm run lint && VITE_API_URL=/api/v1 npm run build`: **0 errors** (`30` warnings), production bundle built cleanly.
- Deployment configs validated: `frontend/vercel.json`, `frontend/netlify.toml`, `docker-compose.yml`, and `.github/workflows/ci-cd.yml`.

See [DEPLOYMENT.md](DEPLOYMENT.md) for Vercel/Netlify/Docker/AWS/GCP rollout steps.
