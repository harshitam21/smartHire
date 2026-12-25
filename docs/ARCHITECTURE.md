# SmartHire AI — System Architecture Documentation

## 1. Executive Summary
**SmartHire AI** is an AI-driven mock interview, multimodal delivery assessment, and candidate intelligence platform built with a **React + TypeScript + Vite** frontend, a **FastAPI + SQLAlchemy** backend, and a real-time **LiveKit Voice Agent** worker.

### User Roles & Portals
1. **Candidate Studio (`/candidate/*`)**:
   - Upload and parse resumes (`.pdf`, `.txt`, `.md`) for skills, technologies, experience, and education.
   - Schedule and take mock interviews (`technical`, `hr`, `behavioral`, `aptitude`, `comprehensive`) with pre-flight camera, microphone, and network checks.
   - Answer hands-free via real-time voice STT or typed input, with automatic webcam + audio session recording, playback, reattempt history, and downloadable HTML/JSON reports.
2. **Recruiter Hub (`/recruiter/*`)**:
   - Rank and compare up to 4 candidates side-by-side across rubric scores and resume skills.
   - Create/delete reusable interview templates and assign mock rounds directly to candidates.
   - Inspect candidate **Evaluation Insights** (rubric scores, voice delivery metrics, visual attention timeline, per-question breakdown, reattempt history, and downloadable video recordings/reports) without triggering live camera or sensor tracking on the reviewer's device.
3. **Admin Console (`/admin/*`)**:
   - View platform metrics and searchable/expandable security audit logs (`AuditLog`).
   - Filter users by role (`candidate`, `recruiter`, `admin`), toggle account status (`is_active`), or delete users.
   - Inspect and adjust evaluation rubric weight allocations and AI provider settings.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 19 + TypeScript + Vite)"]
        LP["LandingPage & LoginCard (/)"]
        Layout["Layout (Topbar Navigation + Role Portals)"]
        Room["InterviewRoom.tsx"]
        MP["MediaPipe FaceLandmarker (numFaces=3)"]
        WA["Web Audio AnalyserNode (RMS / Pitch / Pauses)"]
        MR["MediaRecorder (WebM/MP4 Video + Audio)"]
        LKClient["livekit-client WebRTC Room"]
    end

    subgraph Backend["FastAPI Backend (/api/v1)"]
        Auth["auth.py (JWT + bcrypt)"]
        Users["users.py (RBAC Directory)"]
        Resumes["resumes.py + resume_parser.py"]
        Interviews["interviews.py"]
        Admin["admin.py (Metrics & Audit Logs)"]
        Speech["speech_analyzer.py"]
        Vision["vision_analyzer.py"]
        Scoring["scoring_engine.py"]
        Gen["interview_generator.py"]
    end

    subgraph Realtime["Real-Time Voice Pipeline"]
        LKCloud["LiveKit Cloud WebRTC Server"]
        Worker["livekit_agent.py (Worker)"]
        VAD["Silero VAD (threshold=0.75)"]
        Whisper["Groq Whisper Large v3 Turbo (EN + Keyterms Prompt)"]
        LLM["Groq gpt-oss-20b / Gemini 2.5 Flash"]
        TTS["Deepgram Aura-2 TTS"]
    end

    subgraph ExternalAndStorage["External AI & Persistence"]
        Gemini["Google Gemini 2.5 Flash REST API"]
        GTTS["gTTS Fallback"]
        DB["SQLAlchemy (SQLite smarthire.db / PostgreSQL)"]
        Disk["Local File Storage (uploads/ & uploads/recordings/)"]
    end

    LP --> Auth
    Layout --> Users
    Layout --> Resumes
    Layout --> Interviews
    Layout --> Admin

    Room --> MP
    Room --> WA
    Room --> MR
    Room <-->|"WebRTC Audio & DataChannel (transcript, question_context)"| LKCloud
    Room -->|"Fallback VAD Audio / AI Reply / TTS"| Interviews
    Room -->|"POST /recording (WebM)"| Interviews

    LKCloud <--> Worker
    Worker --> VAD --> Whisper --> LLM --> TTS
    Worker -->|"Reads session questions & title"| DB

    Interviews --> Gen --> Gemini
    Interviews --> Speech
    Interviews --> Vision
    Interviews --> Scoring
    Interviews --> GTTS
    Resumes --> Disk
    Interviews --> Disk
    Auth & Users & Resumes & Interviews & Admin --> DB
```

---

## 3. Repository Structure

```text
smarthire/
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI app, CORS, lifespan init_db & demo seed
│   │   ├── api/
│   │   │   ├── __init__.py              # Mounts /auth, /users, /resumes, /interviews, /admin
│   │   │   ├── deps.py                  # get_current_user, require_roles, log_activity
│   │   │   ├── auth.py                  # /register, /login, /oauth2
│   │   │   ├── users.py                 # User directory, status toggle, deletion
│   │   │   ├── resumes.py               # Resume upload, parsing, listing, deletion
│   │   │   ├── interviews.py            # Sessions, templates, livekit-token, STT/TTS, recording, reports
│   │   │   └── admin.py                 # Platform metrics, audit logs, system settings
│   │   ├── core/
│   │   │   ├── config.py                # Pydantic BaseSettings (.env loading)
│   │   │   ├── database.py              # SQLAlchemy engine, SessionLocal, SQLite column migrations
│   │   │   ├── security.py              # bcrypt hashing & HS256 JWT creation/verification
│   │   │   └── types.py                 # Custom email validation type
│   │   ├── models/                      # ORM models: User, Resume, InterviewTemplate, InterviewSession, AuditLog, SystemSetting
│   │   ├── schemas/                     # Pydantic v2 I/O schemas
│   │   └── services/
│   │       ├── resume_parser.py         # PDF/TXT extraction + skill/experience/education ontology
│   │       ├── interview_generator.py   # Gemini 2.5 Flash question generation + offline QUESTION_BANK fallback
│   │       ├── livekit_agent.py         # LiveKit AgentSession worker (Silero VAD + Groq Whisper + LLM + TTS)
│   │       ├── speech_analyzer.py       # Spoken vs typed analysis, WPM, filler detection, acoustic telemetry
│   │       ├── vision_analyzer.py       # Eye-contact, multi-face, tracking confidence, delivery confidence
│   │       └── scoring_engine.py        # 4-pillar rubric aggregator & timeline/voice/vision summary
│   ├── uploads/recordings/              # Persisted session camera recordings (.webm/.mp4)
│   └── smarthire.db                     # Default local SQLite database
├── frontend/
│   └── src/
│       ├── App.tsx                      # Router & role-protected routes (/login redirects to /)
│       ├── index.css                    # Tailwind CSS + card/button utilities + animations
│       ├── store/authStore.ts           # Zustand persisted JWT + user state
│       ├── lib/
│       │   ├── api.ts                   # Axios instance with Bearer interceptor & 401 redirect to /
│       │   └── faceMonitor.ts           # MediaPipe FaceLandmarker singleton (numFaces=3, gaze zone, blendshapes)
│       ├── components/
│       │   ├── Layout.tsx               # Sticky topbar navigation, profile dropdown, mobile drawer
│       │   ├── LoginCard.tsx            # Reusable sign-in card with Quick Demo Access (embedded on /)
│       │   └── ProtectedRoute.tsx       # JWT & role guard
│       └── pages/
│           ├── LandingPage.tsx          # White-themed landing page + embedded #login + interactive demo + boards
│           ├── RegisterPage.tsx         # Candidate / Recruiter signup
│           ├── candidate/               # CandidateDashboard, ResumeManager, InterviewList, InterviewRoom
│           ├── recruiter/               # RecruiterDashboard, CandidateList, TemplateManager
│           └── admin/                   # AdminDashboard, UserManagement, SystemSettings
└── docs/
    ├── ARCHITECTURE.md
    ├── API_SPECIFICATION.md
    └── DATABASE_SCHEMA.md
```

---

## 4. Core End-to-End Pipelines

### 4.1 Authentication & Embedded Landing Sign-In
- Unauthenticated visitors land on `/` ([LandingPage.tsx](file:///home/harshi/Documents/2/smarthire/frontend/src/pages/LandingPage.tsx)), which embeds [LoginCard.tsx](file:///home/harshi/Documents/2/smarthire/frontend/src/components/LoginCard.tsx) at `#login` (no separate login page; `/login` redirects to `/`).
- Users authenticate via `POST /api/v1/auth/login` (bcrypt verification + HS256 JWT stored in `authStore` / `localStorage`), and role-specific routes are enforced on both frontend (`ProtectedRoute`) and backend (`require_roles`).
- Startup seeding in [main.py](file:///home/harshi/Documents/2/smarthire/backend/app/main.py) creates default `candidate@smarthire.ai`, `recruiter@smarthire.ai`, and `admin@smarthire.ai` demo accounts plus default `scoring_weights`.

### 4.2 Interview Room Lifecycle & Multimodal Capture

```mermaid
sequenceDiagram
    actor Candidate
    participant UI as InterviewRoom.tsx
    participant Media as MediaPipe & WebAudio & MediaRecorder
    participant API as FastAPI (/api/v1/interviews)
    participant LK as LiveKit Agent Worker

    Candidate->>UI: Open pending session
    UI->>API: GET /interviews/templates (Network latency check)
    Candidate->>UI: Click "Allow Camera & Microphone"
    UI->>Media: navigator.mediaDevices.getUserMedia(video, audio)
    Candidate->>UI: Click "Start Interview"
    UI->>API: POST /sessions/{id}/start
    UI->>Media: Start MediaRecorder (WebM/MP4) + AnalyserNode + FaceLandmarker (500ms)
    UI->>API: POST /sessions/{id}/livekit-token
    UI->>LK: Join WebRTC room & publish question_context
    LK-->>UI: Publish transcript chunks (DataChannel topic="transcript")
    Note over UI: Candidate speaks or types; Undo/Pause STT/Backspace handled cleanly
    Candidate->>UI: Submit Answer
    UI->>API: POST /sessions/{id}/answer (input_mode, acoustic_metrics, visual_metrics)
    Candidate->>UI: Click "Finish & View Rubrics"
    UI->>Media: Stop MediaRecorder & stop camera/mic tracks
    UI->>API: POST /sessions/{id}/recording (multipart WebM upload)
    UI->>API: POST /sessions/{id}/complete (proctoring_events, visual_attention_summary)
    API-->>UI: Computed InterviewSessionOut + detailed_metrics
```

1. **Explicit Permission & Pre-Flight Gate (`pending` state)**:
   - Camera and microphone are never acquired silently on mount; `permissionGranted` starts `false` per session entry and resets on completion/reattempt.
   - Candidates must grant live video + audio tracks and pass the network ping before **Start Interview** unlocks. Toggle buttons to turn camera/mic off mid-session are intentionally removed.
2. **Real-Time Voice & Editing Controls (`in_progress` state)**:
   - Primary voice path: LiveKit WebRTC room (`livekit_agent.py`) runs **Silero VAD** (`activation_threshold=0.75`, `min_speech_duration=0.35`, `min_silence_duration=0.75`) feeding **Groq Whisper Large v3 Turbo** (`language="en"`, primed with `prompt` containing question keywords).
   - Fallback voice path (when LiveKit agent is offline): Web Audio energy VAD chunks speech segments to `POST /interviews/transcribe` (Gemini multimodal audio) and `POST /sessions/{id}/ai-reply`.
   - Note: Browser-native `window.SpeechRecognition` / `webkitSpeechRecognition` and startup question narration (`speechSynthesis` / `session.say` at room join) are disabled so the candidate can start quietly and edit freely with **Pause Voice STT**, **Undo Last Phrase**, and **Clear**.
3. **Acoustic Delivery & Spoken-vs-Typed Separation**:
   - Web Audio `AnalyserNode` (150ms interval) measures RMS loudness (dB), volume consistency %, spectral peak pitch variation proxy (85–400 Hz), silence ratio %, and pauses `>= 1.8s`.
   - `spokenCharsRef` vs `typedCharsRef` tracks `input_mode` (`spoken`, `typed`, `mixed`), ignoring deletions/backspaces and minor typo edits (`<= 15` chars).
   - [speech_analyzer.py](file:///home/harshi/Documents/2/smarthire/backend/app/services/speech_analyzer.py) and [vision_analyzer.py](file:///home/harshi/Documents/2/smarthire/backend/app/services/vision_analyzer.py) return explicit `status: "not_applicable"` / `None` for voice tone and voice-confidence fields whenever an answer is `typed`, preventing fabricated scores.
4. **Visual Attention, Multi-Face & Proctoring Timeline**:
   - [faceMonitor.ts](file:///home/harshi/Documents/2/smarthire/frontend/src/lib/faceMonitor.ts) samples the local `<video>` at 2 FPS using MediaPipe `FaceLandmarker` (`numFaces: 3`) to detect face visibility, multi-person presence (`faceCount > 1`), directional gaze zone, and blendshape centering.
   - Sustained events (`face_not_visible` >= 3s, `prolonged_offscreen_gaze` >= 4s, `multiple_faces` >= 1.5s) and browser integrity events (`tab_switch`, `window_blur`, `clipboard_paste`, `fullscreen_exit`) are recorded as neutral timestamped entries (`[MM:SS]`).
5. **Camera Recording, Playback & Recruiter Inspection**:
   - `MediaRecorder` captures combined video+audio (`video/webm;codecs=vp9,opus` fallback chain) during `in_progress`, uploads via `POST /sessions/{id}/recording` on finish, and streams back via JWT-authenticated `GET /sessions/{id}/recording` for `<video controls>` playback and download.
   - Recruiters/admins opening `/candidate/interviews/:sessionId` see an **Insights Only** view (camera, microphone, MediaPipe, and VAD hooks are bypassed cleanly).

### 4.3 Rubric Scoring & Reports
In [scoring_engine.py](file:///home/harshi/Documents/2/smarthire/backend/app/services/scoring_engine.py):
- **Overall Score** = `Communication (30%) + Technical (30%) + Confidence (25%) + Professionalism (15%)`.
- **Rating Bands**: `90–100` Excellent, `75–89` Good, `60–74` Average, `40–59` Needs Improvement, `<40` Poor.
- **Reattempts & Exports**:
  - `POST /sessions/{id}/reattempt` snapshots previous scores, responses, `detailed_metrics`, and `video_recording_path` into `attempt_history`, then resets active state to `pending`.
  - `GET /sessions/{id}/report?format=html|json` exports a standalone report containing rubric scores, strengths/weaknesses/suggestions, voice delivery summary, visual attention & timestamped integrity timeline, per-question breakdown, and attempt history.

---

## 5. Data Model Overview

| Table | Key Fields | Purpose |
| :--- | :--- | :--- |
| `users` | `id`, `email`, `hashed_password`, `full_name`, `role`, `organization`, `is_active` | Multi-role accounts (`candidate`, `recruiter`, `admin`) |
| `resumes` | `id`, `user_id`, `filename`, `file_path`, `skills` (JSON), `technologies` (JSON), `experience_years`, `education` (JSON), `summary` | Uploaded resume metadata & NLP skill extraction |
| `interview_templates` | `id`, `title`, `interview_type`, `difficulty`, `domain`, `duration_minutes`, `questions` (JSON), `created_by` | Reusable assessment tracks managed by recruiters/admins |
| `interview_sessions` | `id`, `candidate_id`, `template_id`, `status`, `questions` (JSON), `responses` (JSON), `communication_score`, `confidence_score`, `technical_score`, `professionalism_score`, `overall_score`, `detailed_metrics` (JSON), `attempt_history` (JSON), `video_recording_path`, `recording_duration_seconds` | End-to-end session state, rubric scores, proctoring timeline, attempt snapshots, and video file path |
| `audit_logs` | `id`, `user_id`, `action`, `details` (JSON), `ip_address`, `created_at` | Security & activity audit trail |
| `system_settings` | `id`, `key`, `value` (JSON), `description` | Admin-configurable rubric weights and platform settings |

*(Automatic SQLite `ALTER TABLE` checks run in [database.py](file:///home/harshi/Documents/2/smarthire/backend/app/core/database.py) inside `init_db()` for `attempt_history`, `video_recording_path`, and `recording_duration_seconds`.)*

---

## 6. Runtime Ports & Environment Variables

| Component | Port / Endpoint | Runtime Command / Entry |
| :--- | :--- | :--- |
| **Frontend (Vite)** | `http://localhost:5173` | `cd frontend && npm run dev` |
| **Backend API (FastAPI)** | `http://localhost:8000` (`/api/v1`) | `cd backend && /home/harshi/Documents/1/backend/venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload` |
| **LiveKit Agent Worker** | Outbound WSS (`LIVEKIT_URL`) | `cd backend && /home/harshi/Documents/4/voice-agent/.venv/bin/python -m app.services.livekit_agent dev` |

Key environment variables (`backend/.env`): `DATABASE_URL`, `SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `GROQ_API_KEY`, `UPLOAD_DIR`.

---

## 7. Known Architectural Constraints & Improvement Areas
- **Scoring Semantics**: Technical scoring in `scoring_engine.py` uses expected-keyword coverage and word depth rather than an LLM-as-a-Judge semantic grader.
- **OpenAPI Schema**: `/openapi.json` currently raises `PydanticInvalidForJsonSchema` on custom `_LocalEmailStr` in [types.py](file:///home/harshi/Documents/2/smarthire/backend/app/core/types.py) (runtime endpoints and validation operate normally).
- **Admin Settings Persistence**: [SystemSettings.tsx](file:///home/harshi/Documents/2/smarthire/frontend/src/pages/admin/SystemSettings.tsx) validates that slider weights sum to 100% in the UI, but does not yet persist updated weights back to a `PUT /admin/settings` backend endpoint.
- **Storage**: Resumes and `.webm` camera recordings are stored on local disk (`uploads/`) rather than cloud object storage with byte-range streaming.
