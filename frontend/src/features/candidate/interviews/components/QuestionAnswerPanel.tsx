import { ArrowLeft, ArrowRight, CheckCircle, Send, Sparkles } from 'lucide-react';
import type { InterviewQuestion } from '../../../../types';

interface QuestionAnswerPanelProps {
  sessionStatus: string;
  interviewType?: string;
  isConversational?: boolean;
  currentQuestion: InterviewQuestion;
  isQuestionAnswered: boolean;
  currentQuestionIndex: number;
  totalQuestions: number;
  answerText: string;
  interimTranscript: string;
  isSubmitting: boolean;
  isVoicePaused: boolean;
  lastSpokenSegment: string;
  currentInputMode: 'spoken' | 'typed' | 'mixed';
  isRecordingAudio: boolean;
  isTranscribing: boolean;
  isAiReplying: boolean;
  audioPlaybackBlocked: boolean;
  aiReply: string;
  onToggleVoicePause: () => void;
  onUndoLastPhrase: () => void;
  onClearAnswer: () => void;
  onAnswerChange: (nextVal: string) => void;
  onPasteCapture: () => void;
  onEnableInterviewerAudio: () => void;
  onPreviousQuestion: () => void;
  onSubmitAnswer: () => void;
  onSkipQuestion: () => void;
}

export default function QuestionAnswerPanel(props: QuestionAnswerPanelProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <label className="text-xs font-bold uppercase tracking-wider text-gray-600">
          Candidate Spoken or Typed Response
        </label>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {props.sessionStatus === 'in_progress' && (
            <>
              <button
                type="button"
                onClick={props.onToggleVoicePause}
                className={`px-2.5 py-1 rounded-lg border font-semibold transition ${
                  props.isVoicePaused
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
                title="Pause or resume speech-to-text while editing"
              >
                {props.isVoicePaused ? 'Resume Voice STT' : 'Pause Voice STT'}
              </button>
              {props.lastSpokenSegment && (
                <button
                  type="button"
                  onClick={props.onUndoLastPhrase}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition"
                >
                  Undo Last Phrase
                </button>
              )}
              {props.answerText && (
                <button
                  type="button"
                  onClick={props.onClearAnswer}
                  className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 font-semibold transition"
                >
                  Clear
                </button>
              )}
            </>
          )}
          <span className="badge-blue capitalize">Mode: {props.currentInputMode}</span>
          <span className="text-gray-400">{props.answerText.length} characters</span>
        </div>
      </div>

      <textarea
        rows={6}
        disabled={props.sessionStatus === 'pending' || props.isSubmitting}
        placeholder={
          props.sessionStatus === 'pending'
            ? 'Complete pre-flight checks to unlock audio/video recording.'
            : props.isConversational
            ? 'Speak naturally with your AI interviewer — your spoken conversation is transcribed here...'
            : props.interviewType === 'aptitude'
            ? 'Explain your logical steps and calculations clearly (voice dictation or typed)...'
            : 'Speak or write your technical reasoning and architecture trade-offs here...'
        }
        className="input-field w-full font-sans text-sm focus:ring-2 focus:ring-brand-500"
        value={props.answerText}
        onChange={(e) => props.onAnswerChange(e.target.value)}
        onPaste={props.onPasteCapture}
      />

      {props.interimTranscript && (
        <div className="text-xs text-gray-500 italic px-2">Transcribing: {props.interimTranscript}...</div>
      )}

      {props.sessionStatus === 'in_progress' && (
        <div className="flex items-center gap-2 text-xs text-gray-500 pt-1">
          <span
            className={`h-2 w-2 rounded-full ${
              props.isRecordingAudio
                ? 'bg-rose-500 animate-ping'
                : props.isTranscribing || props.isAiReplying
                ? 'bg-amber-500 animate-pulse'
                : 'bg-emerald-500'
            }`}
          />
          <span>
            {props.isRecordingAudio
              ? 'Listening to you speak...'
              : props.isTranscribing
              ? 'Transcribing your response...'
              : props.isAiReplying
              ? 'AI Interviewer is responding...'
              : props.isConversational
              ? 'Conversational AI interviewer active — speaks back with follow-ups'
              : 'Question-based mode — AI evaluator listens & gives feedback (no follow-ups)'}
          </span>
        </div>
      )}

      {props.audioPlaybackBlocked && props.sessionStatus === 'in_progress' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-center justify-between gap-3">
          <span>Your browser blocked interviewer speaker playback. Click to unmute AI Interviewer voice.</span>
          <button type="button" onClick={props.onEnableInterviewerAudio} className="btn-primary text-xs py-1 px-3 flex-shrink-0">
            Enable Interviewer Audio
          </button>
        </div>
      )}

      {props.aiReply && (
        <div className="bg-violet-50 border border-violet-200 rounded-xl p-3 text-xs text-violet-950 flex items-start gap-2">
          <Sparkles className="h-4 w-4 text-violet-600 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block mb-0.5">AI Interviewer:</span>
            <span>{props.aiReply}</span>
          </div>
        </div>
      )}

      {props.isQuestionAnswered && (
        <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200">
          <CheckCircle className="h-4 w-4 text-emerald-600 flex-shrink-0" />
          <span>You have recorded a response for this question. Submitting again will update your answer.</span>
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          disabled={props.currentQuestionIndex === 0}
          onClick={props.onPreviousQuestion}
          className="btn-secondary text-xs py-2 px-3 flex items-center gap-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Previous Question
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={props.sessionStatus === 'pending' || props.isSubmitting || !props.answerText.trim()}
            onClick={props.onSubmitAnswer}
            className="btn-primary text-xs py-2 px-4 flex items-center gap-1.5"
          >
            <Send className="h-3.5 w-3.5" />
            {props.isSubmitting ? 'Recording...' : 'Submit & Next Question'}
          </button>

          {props.currentQuestionIndex < props.totalQuestions - 1 && (
            <button type="button" onClick={props.onSkipQuestion} className="btn-secondary text-xs py-2 px-3 flex items-center gap-1">
              Skip <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
