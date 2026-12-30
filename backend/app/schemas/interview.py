from typing import List, Literal, Optional, Any, Dict
from datetime import datetime
from pydantic import BaseModel, ConfigDict
from app.models.interview import InterviewType, DifficultyLevel, SessionStatus

class InterviewTemplateBase(BaseModel):
    title: str
    description: Optional[str] = None
    interview_type: InterviewType = InterviewType.TECHNICAL
    difficulty: DifficultyLevel = DifficultyLevel.MID
    domain: str = "Software Engineering"
    duration_minutes: int = 30
    questions: List[Dict[str, Any]] = []

class InterviewTemplateCreate(InterviewTemplateBase):
    pass

class InterviewTemplateOut(InterviewTemplateBase):
    id: int
    created_by: Optional[int] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)

class InterviewSessionCreate(BaseModel):
    title: str
    template_id: Optional[int] = None
    interview_type: InterviewType = InterviewType.TECHNICAL
    difficulty: DifficultyLevel = DifficultyLevel.MID
    interview_source: Literal["role_based", "resume_based"] = "role_based"
    resume_id: Optional[int] = None
    candidate_id: Optional[int] = None
    scheduled_at: Optional[datetime] = None

class QuestionResponseIn(BaseModel):
    question_id: int
    answer_text: Optional[str] = None
    duration_seconds: Optional[int] = None
    audio_present: Optional[bool] = False
    video_present: Optional[bool] = False
    eye_contact_pct: Optional[float] = None
    dominant_emotion: Optional[str] = None
    hesitation_count: Optional[int] = None
    input_mode: Optional[str] = "spoken"
    acoustic_metrics: Optional[Dict[str, Any]] = None
    visual_metrics: Optional[Dict[str, Any]] = None


class CompleteSessionIn(BaseModel):
    proctoring_events: List[Dict[str, Any]] = []
    visual_attention_summary: Dict[str, Any] = {}

class InterviewSessionOut(BaseModel):
    id: int
    candidate_id: int
    template_id: Optional[int] = None
    title: str
    status: SessionStatus
    interview_type: InterviewType
    difficulty: DifficultyLevel
    questions: List[Dict[str, Any]] = []
    responses: List[Dict[str, Any]] = []
    communication_score: float
    confidence_score: float
    technical_score: float
    professionalism_score: float
    overall_score: float
    strengths: List[str] = []
    weaknesses: List[str] = []
    improvement_suggestions: List[str] = []
    detailed_metrics: Dict[str, Any] = {}
    attempt_history: List[Dict[str, Any]] = []
    has_recording: bool = False
    recording_duration_seconds: Optional[int] = 0
    scheduled_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class GenerateQuestionsRequest(BaseModel):
    interview_type: InterviewType = InterviewType.TECHNICAL
    difficulty: DifficultyLevel = DifficultyLevel.MID
    domain: str = "Software Engineering"
    interview_source: Literal["role_based", "resume_based"] = "role_based"
    resume_id: Optional[int] = None
    num_questions: int = 5

