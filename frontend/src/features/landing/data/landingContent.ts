export interface DemoChapter {
  id: number;
  title: string;
  subtitle: string;
  duration: string;
  badge: string;
  transcript: string;
  aiNote: string;
  metrics: { label: string; value: string; tone: string }[];
}

export const DEMO_CHAPTERS: DemoChapter[] = [
  {
    id: 0,
    title: '01. Resume-to-Question Pipeline',
    subtitle: 'AI parses PDF/DOCX skills and generates role-specific questions with Gemini',
    duration: '0:00 – 0:15',
    badge: 'Resume Parser + Gemini 2.5',
    transcript: 'Extracted Skills: React, TypeScript, Redux, FastAPI, PostgreSQL, Docker (5 yrs exp)',
    aiNote: 'Generated 5 targeted Senior Frontend & System Architecture questions tailored to extracted stack.',
    metrics: [
      { label: 'Skills Extracted', value: '12 Verified', tone: 'text-[#ea580c] bg-[#fff3e8]' },
      { label: 'Question Source', value: 'Gemini AI', tone: 'text-violet-700 bg-violet-50' },
      { label: 'Setup Time', value: '1.8 sec', tone: 'text-emerald-700 bg-emerald-50' },
    ],
  },
  {
    id: 1,
    title: '02. Real-Time Voice Agent & VAD',
    subtitle: 'Hands-free LiveKit + Silero VAD + Whisper conversation with intelligent follow-ups',
    duration: '0:15 – 0:35',
    badge: 'LiveKit + Silero VAD',
    transcript: '"I would introduce Redux or Zustand when shared state across routes becomes hard to manage with Context API..."',
    aiNote: 'AI Interviewer: "Great point on Context re-renders. How would you prevent unnecessary subscriber updates in a large dashboard?"',
    metrics: [
      { label: 'Speaking Pace', value: '138 WPM', tone: 'text-[#ea580c] bg-[#fff3e8]' },
      { label: 'Filler Words', value: '0 detected', tone: 'text-emerald-700 bg-emerald-50' },
      { label: 'Turn Latency', value: '320 ms', tone: 'text-violet-700 bg-violet-50' },
    ],
  },
  {
    id: 2,
    title: '03. MediaPipe Eye-Contact & Attention',
    subtitle: 'On-device facial landmarks monitor screen-facing gaze and posture privately',
    duration: '0:35 – 0:50',
    badge: 'MediaPipe Vision',
    transcript: 'Continuous 2 FPS landmark sampling active — tracking gaze direction, head centering, and engagement.',
    aiNote: 'Observation: Candidate maintained steady camera engagement (92%) with calm, focused pacing.',
    metrics: [
      { label: 'Eye Contact', value: '92% Screen', tone: 'text-emerald-700 bg-emerald-50' },
      { label: 'Engagement', value: 'Focused', tone: 'text-[#ea580c] bg-[#fff3e8]' },
      { label: 'Processing', value: 'On-Device', tone: 'text-slate-700 bg-slate-100' },
    ],
  },
  {
    id: 3,
    title: '04. Rubric Scoring & Savable Reports',
    subtitle: 'Instant weighted assessment, reattempt history tracking, and downloadable HTML/JSON reports',
    duration: '0:50 – 1:10',
    badge: 'Rubric Engine + Exports',
    transcript: 'Overall Score: 88.5% (Good) — Communication 90% • Technical 89% • Confidence 86% • Professionalism 89%',
    aiNote: 'Saved to Reattempt History (#2). Downloadable HTML/PDF & JSON reports available in Candidate & Recruiter portals.',
    metrics: [
      { label: 'Overall Rating', value: '88.5% Good', tone: 'text-emerald-700 bg-emerald-50' },
      { label: 'Attempt History', value: '+11.5% Delta', tone: 'text-[#ea580c] bg-[#fff3e8]' },
      { label: 'Report Export', value: 'HTML / JSON', tone: 'text-violet-700 bg-violet-50' },
    ],
  },
];

export const BOARD_COLUMNS = [
  {
    column: '01 / Candidate Prep Studio',
    accent: 'border-t-[#ff6b00]',
    badge: 'bg-[#fff3e8] text-[#ea580c]',
    cards: [
      {
        title: 'AI Resume & Skill Extraction',
        tag: 'NLP Pipeline',
        desc: 'Upload PDF or text resumes to automatically extract skills, education, and years of experience.',
        stat: 'Auto-tailors questions',
      },
      {
        title: 'Hands-Free Live Interview Room',
        tag: 'LiveKit + VAD',
        desc: 'Speak naturally with real-time voice activity detection, English STT, and responsive AI probing.',
        stat: 'Camera & Mic verified',
      },
      {
        title: 'Reattempt History Tracking',
        tag: 'Progress Log',
        desc: 'Retake any mock session while automatically archiving previous attempt scores and feedback.',
        stat: 'Full attempt snapshots',
      },
    ],
  },
  {
    column: '02 / AI Evaluation Engine',
    accent: 'border-t-violet-600',
    badge: 'bg-violet-50 text-violet-700',
    cards: [
      {
        title: 'Speech & Filler Analysis',
        tag: 'Communication 30%',
        desc: 'Measures speaking pace (WPM), filler words ("um", "like", "basically"), and sentence clarity.',
        stat: '110–160 WPM ideal band',
      },
      {
        title: 'Visual Attention Monitoring',
        tag: 'Confidence 25%',
        desc: 'Browser-side MediaPipe FaceLandmarker computes screen-facing eye contact and engagement.',
        stat: 'Zero video upload lag',
      },
      {
        title: 'Technical Relevance Scoring',
        tag: 'Technical 30%',
        desc: 'Evaluates semantic reasoning, depth of explanation, and question alignment.',
        stat: 'Semantic AI rubrics',
      },
    ],
  },
  {
    column: '03 / Recruiter Intelligence',
    accent: 'border-t-emerald-600',
    badge: 'bg-emerald-50 text-emerald-700',
    cards: [
      {
        title: 'Candidate Ranking Leaderboard',
        tag: 'Analytics',
        desc: 'Automatically ranks candidates across completed rounds by Overall, Technical, and Comm scores.',
        stat: 'Multi-metric matrix',
      },
      {
        title: 'Side-by-Side Comparison',
        tag: 'Compare Mode',
        desc: 'Select up to 4 candidates to compare rubric dimensions, attempts, and verified resume skills.',
        stat: 'Up to 4 candidates',
      },
      {
        title: 'Templates & Report Exports',
        tag: 'Workflows',
        desc: 'Create reusable interview tracks, assign rounds to candidates, and download HTML/JSON reports.',
        stat: '1-click HTML / PDF',
      },
    ],
  },
];

export const RUBRIC_PILLARS = [
  { name: 'Communication Quality', weight: 30, color: 'bg-[#ff6b00]', detail: 'Clarity, WPM pace, filler-word control, and structure' },
  { name: 'Technical Relevance', weight: 30, color: 'bg-violet-600', detail: 'Conceptual accuracy, reasoning depth, and domain fit' },
  { name: 'Confidence & Attention', weight: 25, color: 'bg-emerald-500', detail: 'Eye-contact consistency, engagement, and pacing' },
  { name: 'Professionalism', weight: 15, color: 'bg-slate-700', detail: 'Time management, organization, and etiquette' },
];
