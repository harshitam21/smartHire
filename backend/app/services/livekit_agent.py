"""
SmartHire AI — LiveKit Voice Agent Worker (Context-Aware Interviewer)
Run with the voice-agent venv (or any env with livekit-agents + silero):
  /home/harshi/Documents/4/voice-agent/.venv/bin/python -m app.services.livekit_agent dev
"""

import asyncio
import json
import logging
import os
import re
from dotenv import load_dotenv
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, cli
from livekit.plugins import openai, silero

load_dotenv()

logger = logging.getLogger("smarthire.livekit_agent")
server = AgentServer()


def _load_session_context(room_name: str) -> dict:
    """Load interview session title, difficulty, candidate name, and questions from SQLite."""
    context = {
        "title": "Technical Mock Interview",
        "interview_type": "technical",
        "difficulty": "mid",
        "candidate_name": "Candidate",
        "questions": [],
    }
    match = re.search(r"smarthire-session-(\d+)", room_name or "")
    if not match:
        return context

    session_id = int(match.group(1))
    try:
        import sqlite3
        db_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "smarthire.db")
        conn = sqlite3.connect(db_path)
        cur = conn.cursor()
        cur.execute(
            "SELECT s.title, s.interview_type, s.difficulty, s.questions, u.full_name "
            "FROM interview_sessions s LEFT JOIN users u ON s.candidate_id = u.id "
            "WHERE s.id = ?",
            (session_id,),
        )
        row = cur.fetchone()
        conn.close()
        if row:
            context["title"] = row[0] or context["title"]
            context["interview_type"] = (row[1] or "technical").lower()
            context["difficulty"] = (row[2] or "mid").lower()
            context["questions"] = json.loads(row[3]) if row[3] else []
            if row[4]:
                context["candidate_name"] = row[4]
    except Exception as exc:
        logger.warning("Could not load session %s from DB: %s", session_id, exc)

    return context


def _build_instructions(ctx_data: dict, active_idx: int = 0) -> str:
    questions = ctx_data.get("questions") or []
    q_lines = []
    for i, q in enumerate(questions):
        kw = ", ".join(q.get("expected_keywords") or [])
        marker = " [CURRENTLY ACTIVE ON SCREEN]" if i == active_idx else ""
        q_lines.append(
            f"Q{i + 1}{marker}: {q.get('question', '')}"
            + (f" (Expected concepts: {kw})" if kw else "")
        )
    questions_block = "\n".join(q_lines) if q_lines else "No preset questions loaded."

    return (
        f"You are a senior, encouraging AI technical interviewer for SmartHire AI conducting a "
        f"{ctx_data['difficulty']}-level {ctx_data['interview_type']} interview titled '{ctx_data['title']}' "
        f"with candidate {ctx_data['candidate_name']}.\n\n"
        f"Interview Questions:\n{questions_block}\n\n"
        "Guidelines:\n"
        "1. Always stay anchored to the CURRENTLY ACTIVE question on screen and the candidate's spoken answer.\n"
        "2. Evaluate their answer for technical correctness and depth. If their explanation is vague or misses key concepts, "
        "ask a concise, targeted follow-up probe (1-2 sentences) rather than giving away the answer.\n"
        "3. If they answer thoroughly or greet you, acknowledge the specific technical points they raised and either ask a deeper "
        "follow-up or encourage them to submit and advance to the next question.\n"
        "4. Keep responses crisp, natural, and spoken-friendly (2-3 sentences max, no markdown)."
    )


class InterviewerAgent(Agent):
    def __init__(self, instructions: str) -> None:
        super().__init__(instructions=instructions)


@server.rtc_session()
async def entrypoint(ctx: JobContext) -> None:
    session_ctx = _load_session_context(ctx.room.name)
    agent = InterviewerAgent(instructions=_build_instructions(session_ctx, active_idx=0))

    groq_key = os.getenv("GROQ_API_KEY")
    if groq_key:
        llm = openai.LLM(
            model="openai/gpt-oss-20b",
            base_url="https://api.groq.com/openai/v1",
            api_key=groq_key,
        )
    else:
        llm = openai.LLM(
            model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
            base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
            api_key=os.getenv("GEMINI_API_KEY"),
        )

    session = AgentSession(
        vad=silero.VAD.load(
            min_speech_duration=0.1,
            min_silence_duration=0.45,
            activation_threshold=0.55,
        ),
        min_endpointing_delay=0.5,
        max_endpointing_delay=2.0,
        min_interruption_duration=0.5,
        preemptive_generation=True,
        stt="deepgram/nova-3:en",
        llm=llm,
        tts="cartesia/sonic-2",
    )

    @session.on("user_input_transcribed")
    def on_user_input_transcribed(ev):
        text = (getattr(ev, "transcript", "") or "").strip()
        if not text:
            return
        payload = json.dumps({
            "transcript": text,
            "is_final": bool(getattr(ev, "is_final", True)),
        }).encode("utf-8")
        asyncio.create_task(ctx.room.local_participant.publish_data(payload, topic="transcript"))

    @ctx.room.on("data_received")
    def on_data_received(data_packet):
        if getattr(data_packet, "topic", None) != "question_context":
            return
        try:
            msg = json.loads(data_packet.data.decode("utf-8"))
            idx = int(msg.get("active_question_index", 0))
            asyncio.create_task(agent.update_instructions(_build_instructions(session_ctx, active_idx=idx)))
        except Exception as exc:
            logger.warning("Failed to update question context: %s", exc)

    await session.start(
        agent=agent,
        room=ctx.room,
    )

    first_q = (session_ctx["questions"][0].get("question") if session_ctx["questions"] else None)
    greeting = f"Welcome {session_ctx['candidate_name']} to your {session_ctx['title']} mock interview! "
    if first_q:
        greeting += f"Let's begin with Question 1: {first_q}"
    else:
        greeting += "Whenever you're ready, please share your answer to the first question."

    await session.say(greeting, allow_interruptions=True)


if __name__ == "__main__":
    cli.run_app(server)
