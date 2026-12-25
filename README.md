# SmartHire AI — AI-Powered Mock Interview & Candidate Assessment Platform

SmartHire AI is a full-stack interview intelligence platform built with **FastAPI**, **React 19 + TypeScript**, **LiveKit**, **MediaPipe Vision**, and **Google Gemini**. It provides role-based portals for **Candidates**, **Recruiters**, and **Admins**, combining voice-first mock interviews, real-time computer vision & proctoring telemetry, semantic rubric evaluation, and exportable data reports.

---

## Key Features

### Role-Based Portals & Authentication
- **RBAC Security**: JWT authentication (`PyJWT` + `bcrypt`), API dependency guards (`require_roles`), and frontend route guards (`ProtectedRoute`).
- **Google OAuth (Candidates Only)**: `Continue with Google` / `Sign up with Google` via Google Identity Services (`GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID`). Recruiters and Admins sign in via email/password.
- **Candidate Portal**: Resume upload & AI skill extraction (`.pdf`, `.txt`, `.md`), interview scheduling, pre-flight hardware checks, live AI mock interviews, attempt history, and assessment reports.
- **Recruiter Portal**: Candidate analytics, side-by-side comparison, leaderboard, session insights with video playback, and custom interview template management.
- **Admin Portal**: User governance, platform telemetry, rubric weight configuration, and audit logs.

### Pre-Flight Hardware Check & Live Interview Room
- **Dedicated Pre-Flight Check** (`/candidate/interviews/:sessionId/check`): Step-by-step verification for **Speaker**, **Camera**, **Microphone** (with Web Audio noise suppression), **Network**, and **Fullscreen** readiness before launching the interview.
- **Real-Time Voice Pipeline**: LiveKit room connection with `app.services.livekit_agent` (Silero VAD, Groq Whisper STT, Gemini evaluation feedback without unwanted follow-up question loops, and TTS playback) plus browser Web Audio VAD + `/api/v1/interviews/transcribe` fallback.
- **Computer Vision, Body Language & Proctoring**:
  - Client-side MediaPipe `FaceLandmarker` tracking (`faceMonitor.ts`) for eye contact, 3D head-roll tilt, posture stability score, and body-language state (`Poised & Engaged`, `Focused & Steady`, `Calm / Neutral`, `Tense / Hesitant`, `Looking Down / Distracted`, `Unsteady Posture`).
  - Repeated downward-gaze detection (`repeated_downward_gaze`) distinguishing sustained/repeated phone or off-screen reading from brief keyboard glances while typing.
  - Fullscreen lock, workspace/tab-switch detection, swipe-navigation blocking, and clipboard paste logging with a progressive 3-warning enforcement modal.

### Semantic Scoring & Assessment Reports
- **Weighted Rubric**: Communication (**30%**), Confidence (**25%**), Technical (**30%**), Professionalism (**15%**).
- **Semantic & Acoustic Evaluation** (`scoring_engine.py`, `speech_analyzer.py`, `vision_analyzer.py`): Evaluates answers semantically (not brittle keyword-only matching), tolerates STT phrasing variations, skips unanswered questions cleanly when computing question averages, and blends speaking WPM, vocal consistency, filler count, posture stability, and gaze attention.
- **Reattempt History**: Automatically archives completed evaluated attempts into `attempt_history` while filtering out empty `0.0%` aborted attempts.
- **In-App Playback vs. Data-Only Savable Reports**:
  - On-screen assessment views (`CompletedSummaryCard` and `ReviewerInsightsView`) retain session camera/audio video playback and download controls.
  - Savable exports (**Save Report (HTML)**, **Export JSON**, and **Print / Save PDF**) generate clean data-only reports without video recordings or camera captures.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python, FastAPI (`0.115.5`), SQLAlchemy (`2.0.36`), Pydantic v2, PostgreSQL (`psycopg2-binary`) / SQLite, `pypdf`, `httpx` |
| **Voice Agent** | LiveKit Agents (`app.services.livekit_agent`), Silero VAD, Groq Whisper STT, Google Gemini (`gemini-2.5-flash`) |
| **Frontend** | React 19, TypeScript, Vite (`8.x`), Tailwind CSS v4, React Router v7, Zustand, TanStack Query, Axios, Lucide React |
| **Client Vision & Audio** | `@mediapipe/tasks-vision` (`FaceLandmarker`), `livekit-client`, Web Audio API noise suppression (`audioNoiseFilter.ts`) |

---

## Project Structure

```text
smarthire/
├── backend/
│   ├── app/
│   │   ├── api/            # Auth, Users, Resumes, Interviews, Admin routes
│   │   ├── core/           # Settings, database setup, JWT/bcrypt security
│   │   ├── models/         # SQLAlchemy ORM models
│   │   ├── schemas/        # Pydantic request/response schemas
│   │   └── services/       # AI question generator, scoring, speech, vision, LiveKit agent
│   ├── tests/              # Pytest API & pipeline test suite
│   ├── .env.example        # Environment variable template
│   └── run.py              # Development ASGI entry point
├── frontend/
│   └── src/
│       ├── components/     # Shared layout (Layout, ProtectedRoute) & UI primitives
│       ├── features/       # Modular domain slices: admin, auth, candidate, landing, recruiter
│       ├── lib/            # API client, MediaPipe faceMonitor, audioNoiseFilter, utilities
│       ├── store/          # Zustand auth state
│       └── types/          # Shared TypeScript interfaces
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   └── API_SPECIFICATION.md
└── docker-compose.yml
```

---

## Documentation

- [Architecture Documentation](./docs/ARCHITECTURE.md)
- [Database Schema & ERD](./docs/DATABASE_SCHEMA.md)
- [API Specification](./docs/API_SPECIFICATION.md)

---

## Pre-Seeded Demo Accounts

Demo accounts are automatically seeded on backend startup:

| Role | Email | Password | Access |
| :--- | :--- | :--- | :--- |
| **Candidate** | `candidate@smarthire.ai` | `Candidate@12345` | Resume Upload, Pre-Flight Check, Mock Interviews |
| **Recruiter** | `recruiter@smarthire.ai` | `Recruiter@12345` | Candidate Analytics, Insights, Template Studio |
| **Admin** | `admin@smarthire.ai` | `Admin@12345` | User Management, Scoring Rubric Settings, Audit Logs |

---

## Local Setup & Startup

### 1. Start PostgreSQL & Configure `backend/.env`
The backend defaults to PostgreSQL (`postgresql://smarthire_user:smarthire_password@localhost:5432/smarthire_db`):
```bash
# Start local PostgreSQL via Docker Compose or Podman
docker compose up -d postgres
# Or using rootless Podman:
podman run -d --name smarthire-postgres --restart=always \
  -e POSTGRES_USER=smarthire_user -e POSTGRES_PASSWORD=smarthire_password -e POSTGRES_DB=smarthire_db \
  -p 5432:5432 -v smarthire_pgdata:/var/lib/postgresql/data docker.io/library/postgres:16-alpine
```
Copy `backend/.env.example` to `backend/.env` and fill in the keys you need:
- `GEMINI_API_KEY` — Google AI Studio key for question generation, answer evaluation, and audio transcription fallback.
- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` — LiveKit Cloud credentials for real-time voice sessions.
- `GOOGLE_CLIENT_ID` — Google OAuth 2.0 Web Client ID for candidate Google Sign-In/Sign-Up (add `http://localhost:5173` and `http://127.0.0.1:5173` under **Authorized JavaScript origins** in Google Cloud Console).

### 2. Backend API Server
```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
# API: http://localhost:8000
# Swagger Docs: http://localhost:8000/docs
```

### 3. LiveKit Voice Agent Worker (Optional, for LiveKit Voice Mode)
```bash
cd backend
python -m app.services.livekit_agent dev
```

### 4. Frontend Development Server
```bash
cd frontend
npm install
npm run dev
# App: http://localhost:5173
```

### 5. Automated Checks & Builds
```bash
# Backend tests
cd backend && pytest tests/ -v

# Frontend TypeScript check & production build
cd frontend && npm run build
```

### 6. Docker Compose (PostgreSQL + Backend + Frontend)
```bash
docker compose up --build
```
- Frontend UI: `http://localhost:5173`
- Backend API: `http://localhost:8000`
- PostgreSQL: `localhost:5432`
