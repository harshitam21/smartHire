# SmartHire AI — AI-Powered Mock Interview & Candidate Assessment Platform

SmartHire AI is a full-stack interview intelligence platform built with **FastAPI**, **React 19 + TypeScript**, **PostgreSQL 16**, **Redis 7**, **LiveKit**, **MediaPipe Vision**, and **Google Gemini / Groq**. It provides separate portals for **Candidates**, **Recruiters**, and **Admins**, combining **Role-Based** and **Resume-Based** AI mock interviews, real-time voice & computer-vision proctoring, semantic rubric evaluation, and dedicated PDF analytics reports.

---

## Live Architecture

| Component | Deployment |
| :--- | :--- |
| **Frontend** | AWS Amplify Gen 3 (`https://smarthire.amplify.app`, SPA routing via `amplify.jsonc` `spa_fallback`) |
| **Backend API + Voice + Data** | AWS EC2 Ubuntu running Docker Compose (`docker-compose.aws.yml`): `backend` (FastAPI), `livekit-agent` (LiveKit worker), `postgres` (PostgreSQL 16), `redis` (Redis 7), `frontend` (Nginx), and `caddy` (automatic HTTPS via `Caddyfile`) |

---

## Key Features

### Authentication & Role Isolation
- **Separate Login Portals**: Dedicated `/login/candidate`, `/login/recruiter`, and private `/admin/login` routes (not linked publicly). `POST /api/v1/auth/login` enforces `expected_role` and returns `403` on portal mismatch.
- **Hardened Security**:
  - `POST /api/v1/auth/register` blocks `admin` self-registration (`403`) and requires 8+ character passwords (`bcrypt` cost factor `12`).
  - JWTs include a unique `jti`; `POST /api/v1/auth/logout` revokes tokens server-side in **Redis** (`revoked_jwt:{jti}`).
  - Redis sliding-window rate limiting on auth endpoints (`AuthRateLimitMiddleware`) and hardened HTTP security headers.
  - Frontend uses `sessionStorage` and verifies active sessions live against `GET /api/v1/auth/me` via `ProtectedRoute`.
  - No demo credentials in frontend code; demo accounts are never auto-seeded when `ENVIRONMENT=production`.
- **Google OAuth (Candidates Only)**: Verified Google Sign-In/Sign-Up via `POST /api/v1/auth/google` (Google Identity Services). Recruiters and Admins authenticate with email and password only.

### Candidate Portal
- **Dashboard** (`/candidate/dashboard`): Readiness overview, recent sessions, and rubric summary.
- **Resume & Skills** (`/candidate/resume`): Hybrid AI resume parser (`PDF`, `DOCX`, `TXT`, `MD`) using Gemini/Groq with deterministic normalization for crisp summaries, deduplicated `Technologies` vs `Core Competencies`, concise reverse-chronological experience bullets, education entries, and **Re-analyze** support.
- **Mock Interviews** (`/candidate/interviews`):
  - **Role-Based** (default): Strictly scoped to the selected target role, interview type, and difficulty — zero resume bleed.
  - **Resume-Based**: Explicitly tailored to the candidate's uploaded resume skills, technologies, and experience.
  - **Type-Specific Rounds**: Technical, Aptitude & Logic, Behavioral (STAR), HR (personality & ethics), and Comprehensive.
- **Pre-Flight Check** (`/candidate/interviews/:sessionId/check`): Speaker, Camera, Microphone (Web Audio noise suppression), Network, and Fullscreen checks.
- **Live Interview Room** (`/candidate/interviews/:sessionId`):
  - LiveKit voice worker (`app.services.livekit_agent`) with Silero VAD, Groq Whisper STT, adaptive DSP noise suppression, and a short deterministic welcome (never narrates question text aloud).
  - Client-side MediaPipe `FaceLandmarker` (eye contact, gaze direction, head tilt, posture stability, repeated downward-gaze detection) and `ObjectDetector` (**mobile phone detection**).
  - Fullscreen lock, tab/workspace-switch detection, swipe-navigation blocking, and clipboard paste logging with a 3-warning enforcement flow.
  - Input/output safety guardrails (`guardrails.py`): prompt-injection detection, abusive-content boundaries, secret/PII redaction, and strict interview-type question isolation.
- **Interview History** (`/candidate/history`): Searchable, filterable table of evaluated sessions with pillar scores, attempt counts, **Report**, and **Retry** actions.
- **Analytics** (`/candidate/analytics`): KPIs, score trend chart, average pillar radar chart, breakdown by interview type, and recurring strengths/focus areas.
- **Reminders** (`/candidate/reminders`): Upcoming pending/in-progress sessions plus personal practice reminders.
- **Profile & Settings** (`/candidate/profile`): Update name, phone, and organization (`PUT /api/v1/auth/me`) and change password (`POST /api/v1/auth/change-password`).

### Recruiter & Admin Portals
- **Recruiter Portal**: Candidate leaderboard, side-by-side comparison, session insights with video playback, and interview template management (`/recruiter/*`).
- **Admin Console**: User governance, platform telemetry, configurable scoring weight rubrics, and audit logs (`/admin/*`).

### Evaluation & PDF Analytics Reports
- **Type-Aware Weighted Rubric & Substance Gating**: Evaluates Communication, Confidence, Technical/Domain, and Professionalism via real LLM scoring (no offline fallback; returns `503` if LLM keys are missing/unreachable). Blends acoustic metrics (WPM, filler count, volume consistency) and visual attention telemetry.
- **Dedicated PDF Report** (`/candidate/interviews/:sessionId/report`): Clean, printable analytics report with inline SVG charts (donut gauge, per-question bars, pillar radar, speaking-pace bar, attempt trend) and zero video/screenshots in print exports.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.12+, FastAPI (`0.115.5`), SQLAlchemy (`2.0.36`), Pydantic v2, PostgreSQL 16 (`psycopg` / `psycopg2-binary`), Redis 7 (`redis>=5.2`), `PyJWT`, `bcrypt`, `pypdf`, `httpx`, `livekit-api` |
| **Voice Worker** | LiveKit Agents (`1.9.1`), `livekit-plugins-openai`, `livekit-plugins-silero`, `numpy`, Groq Whisper STT, Google Gemini / Groq LLM |
| **Frontend** | React 19, TypeScript, Vite (`8.x`), Tailwind CSS v4, React Router v7, Zustand, Axios, Lucide React, `react-hot-toast` |
| **Vision & Audio** | `@mediapipe/tasks-vision` (`FaceLandmarker`, `ObjectDetector`), `livekit-client`, Web Audio API noise suppression |
| **Deployment & CI** | Docker Compose (`docker-compose.aws.yml`), Caddy 2 (TLS/reverse proxy), AWS EC2, AWS Amplify Gen 3 (`amplify.jsonc`), GitHub Actions (`.github/workflows/ci-cd.yml`) |

---

## Project Structure

```text
smarthire/
├── backend/
│   ├── app/
│   │   ├── api/            # Auth, Users, Resumes, Interviews, Admin routes
│   │   ├── core/           # Config, database, Redis client, JWT/bcrypt, rate limiting
│   │   ├── models/         # SQLAlchemy ORM models
│   │   ├── schemas/        # Pydantic request/response schemas
│   │   └── services/       # Question generator, resume parser, scoring, guardrails, speech, vision, LiveKit agent
│   ├── tests/              # Pytest suite (33 tests)
│   ├── Dockerfile          # FastAPI backend image
│   ├── Dockerfile.worker   # LiveKit voice worker image
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/     # Layout, ProtectedRoute, shared UI primitives
│   │   ├── features/       # admin, auth, candidate, landing, recruiter
│   │   ├── lib/            # Axios client, MediaPipe faceMonitor, audioNoiseFilter, utils
│   │   ├── store/          # Zustand sessionStorage auth store
│   │   └── types/          # Shared TypeScript interfaces
│   └── amplify.jsonc       # Amplify Gen 3 SPA routing config
├── amplify.jsonc           # Root Amplify Gen 3 SPA routing config
├── Caddyfile               # HTTPS reverse proxy config for EC2
├── docker-compose.yml      # Local development stack
└── docker-compose.aws.yml  # Production EC2 stack
```

---

## Local Setup

### 1. Start PostgreSQL & Redis
```bash
docker compose up -d postgres redis
# Or with Podman:
podman start smarthire-postgres smarthire-redis
```

### 2. Configure `backend/.env`
Copy `backend/.env.example` to `backend/.env` and set:
- `DATABASE_URL` — e.g. `postgresql://smarthire_user:smarthire_password@localhost:5432/smarthire_db`
- `REDIS_URL` — e.g. `redis://localhost:6379/0`
- `SECRET_KEY` — random string (>= 32 chars in production)
- `GEMINI_API_KEY` and/or `GROQ_API_KEY` — required for AI question generation, resume parsing, evaluation, and replies
- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` — for real-time voice interviews
- `GOOGLE_CLIENT_ID` — for candidate Google Sign-In/Sign-Up

### 3. Run Backend API & LiveKit Worker
```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Separate terminal for LiveKit voice agent:
python -m app.services.livekit_agent dev
```

### 4. Run Frontend
```bash
cd frontend
npm install
npm run dev
# App: http://localhost:5173
```

### 5. Run Tests & Production Build
```bash
# Backend tests (requires local PostgreSQL & Redis)
cd backend && GEMINI_API_KEY="" GROQ_API_KEY="" PYTHONPATH=. pytest tests/ -v

# Frontend TypeScript check & build
cd frontend && npx tsc -b && npm run build
```

---

## Production Deployment (EC2 + Amplify Gen 3)

### Backend Stack on AWS EC2
Ensure the EC2 Security Group allows ports `22`, `80`, and `443`, and the root EBS volume is at least `20 GiB` for the `livekit-agent` image.
```bash
cd ~/smartHire
git pull origin main
sudo docker compose -f docker-compose.aws.yml up -d --build
```
Set `VITE_API_URL=https://<your-domain>/api/v1` in Amplify environment variables and ensure `CORS_ORIGINS` on EC2 includes your Amplify origin (e.g. `https://smarthire.amplify.app`).

---

## Documentation

- [Architecture Documentation](./docs/ARCHITECTURE.md)
- [Database Schema & ERD](./docs/DATABASE_SCHEMA.md)
- [API Specification](./docs/API_SPECIFICATION.md)
