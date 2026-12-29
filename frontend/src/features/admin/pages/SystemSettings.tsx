import React, { useEffect, useState } from 'react';
import { Sliders, Save, Cpu, RotateCcw, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '../../../lib/api';
import toast from 'react-hot-toast';

const DEFAULT_WEIGHTS = {
  communication: 0.30,
  confidence: 0.25,
  technical: 0.30,
  professionalism: 0.15,
};

export default function SystemSettings() {
  const [settings, setSettings] = useState<any>({
    scoring_weights: DEFAULT_WEIGHTS,
    ai_providers: {
      speech_to_text: 'whisper',
      facial_monitoring: 'mediapipe',
      llm_engine: 'gemini-2.5-flash'
    }
  });

  useEffect(() => {
    const fetch = async () => {
      try {
        const { data } = await api.get('/admin/settings');
        setSettings((prev: any) => ({ ...prev, ...data }));
      } catch {
        toast.error('Failed to load system settings');
      }
    };
    fetch();
  }, []);

  const weights = settings.scoring_weights || DEFAULT_WEIGHTS;
  const totalPct = Math.round(
    ((weights.communication || 0) +
      (weights.confidence || 0) +
      (weights.technical || 0) +
      (weights.professionalism || 0)) *
      100
  );

  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (totalPct !== 100) {
      toast.error(`Weights currently sum to ${totalPct}%. Adjust sliders so total equals 100%.`);
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.put('/admin/settings', {
        scoring_weights: weights,
        ai_providers: settings.ai_providers,
      });
      setSettings((prev: any) => ({ ...prev, ...data }));
      toast.success('System configuration saved to database');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to save system configuration');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">Platform &amp; AI Configuration</h1>
          <p className="text-sm text-slate-500 mt-1">
            Tune scoring rubric weight allocations and active AI pipeline providers.
          </p>
        </div>

        <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border ${
          totalPct === 100
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-amber-50 text-amber-700 border-amber-200'
        }`}>
          {totalPct === 100 ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          Total Weight: {totalPct}%
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Scoring Weights */}
        <div className="card space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-lg">
              <Sliders className="h-5 w-5 text-[#ff6b00]" />
              Evaluation Rubric Weights
            </div>
            <button
              type="button"
              onClick={() => setSettings({ ...settings, scoring_weights: DEFAULT_WEIGHTS })}
              className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Adjust how each assessment pillar contributes to the 0–100 composite candidate score.
          </p>

          <div className="space-y-4">
            {[
              { key: 'communication', label: 'Communication Quality', color: 'accent-[#ff6b00]' },
              { key: 'confidence', label: 'Confidence & Attention', color: 'accent-emerald-600' },
              { key: 'technical', label: 'Technical Relevance', color: 'accent-violet-600' },
              { key: 'professionalism', label: 'Professionalism', color: 'accent-slate-700' },
            ].map((item) => (
              <div key={item.key} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/70 space-y-2">
                <div className="flex justify-between text-xs font-bold text-slate-800">
                  <span>{item.label}</span>
                  <span className="text-[#ff6b00]">{Math.round((weights[item.key] || 0) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  className={`w-full cursor-pointer ${item.color}`}
                  value={weights[item.key] || 0}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      scoring_weights: {
                        ...weights,
                        [item.key]: parseFloat(e.target.value)
                      }
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>

        {/* AI Pipelines */}
        <div className="card space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-lg border-b border-slate-100 pb-4">
              <Cpu className="h-5 w-5 text-violet-600" />
              AI Pipeline Configurations
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Speech-to-Text Transcription Engine
                </label>
                <select
                  className="input-field"
                  value={settings.ai_providers?.speech_to_text || 'whisper'}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      ai_providers: { ...(settings.ai_providers || {}), speech_to_text: e.target.value },
                    })
                  }
                >
                  <option value="whisper">Groq / Whisper Large v3 Turbo (Real-time ASR)</option>
                  <option value="deepgram">Deepgram Nova-2</option>
                  <option value="google_speech">Gemini Multimodal Audio Fallback</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Vision &amp; Attention Monitoring Service
                </label>
                <select
                  className="input-field"
                  value={settings.ai_providers?.facial_monitoring || 'mediapipe'}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      ai_providers: { ...(settings.ai_providers || {}), facial_monitoring: e.target.value },
                    })
                  }
                >
                  <option value="mediapipe">Google MediaPipe FaceLandmarker &amp; Iris Tracking</option>
                  <option value="deepface">DeepFace Emotion Recognition</option>
                  <option value="opencv">OpenCV Landmark Tracker</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Question Generation &amp; Assessment LLM
                </label>
                <select
                  className="input-field"
                  value={settings.ai_providers?.llm_engine || 'gemini-2.5-flash'}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      ai_providers: { ...(settings.ai_providers || {}), llm_engine: e.target.value },
                    })
                  }
                >
                  <option value="gemini-2.5-flash">Google Gemini 2.5 Flash</option>
                  <option value="gpt-4o-mini">OpenAI GPT-4o-mini</option>
                  <option value="claude-3-haiku">Anthropic Claude 3 Haiku</option>
                </select>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 flex justify-end">
            <button onClick={handleSave} disabled={saving} className="btn-primary px-5 py-2.5 text-sm font-semibold flex items-center gap-2">
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Configurations'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
