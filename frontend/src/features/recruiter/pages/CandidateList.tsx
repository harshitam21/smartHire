import { useEffect, useState } from 'react';
import { Award, BarChart3, Building, CheckSquare, Mail, Phone, Plus, Search } from 'lucide-react';
import api from '../../../lib/api';
import { downloadSessionReport, isEvaluatedSession } from '../../../lib/utils';
import toast from 'react-hot-toast';
import LoadingSpinner from '../../../components/ui/LoadingSpinner';
import { AssignSessionModal, CandidateCompareModal, CandidateDetailsModal } from '../components/CandidateModals';
import type { DifficultyLevel, InterviewSession, InterviewTemplate, InterviewType, Resume, User } from '../../../types';

export default function CandidateList() {
  const [candidates, setCandidates] = useState<User[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [templates, setTemplates] = useState<InterviewTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<User | null>(null);
  const [assignCandidate, setAssignCandidate] = useState<User | null>(null);
  const [isAssigning, setIsAssigning] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [candRes, resRes, sessRes, tmplRes] = await Promise.all([
          api.get('/users/?role=candidate'),
          api.get('/resumes/'),
          api.get('/interviews/sessions'),
          api.get('/interviews/templates'),
        ]);
        setCandidates(candRes.data);
        setResumes(resRes.data);
        setSessions(sessRes.data);
        setTemplates(tmplRes.data);
      } catch {
        toast.error('Failed to load candidate directory');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const getCandidateResumes = (userId: number) => resumes.filter((r) => r.user_id === userId);
  const getCandidateSessions = (userId: number) => sessions.filter((s) => s.candidate_id === userId);

  const getCandidateMetrics = (userId: number) => {
    const completed = getCandidateSessions(userId).filter(isEvaluatedSession);
    if (completed.length === 0) {
      return { count: 0, overall: 0, technical: 0, communication: 0, confidence: 0, professionalism: 0 };
    }
    const avg = (fn: (s: InterviewSession) => number) =>
      Math.round((completed.reduce((sum, s) => sum + fn(s), 0) / completed.length) * 10) / 10;
    return {
      count: completed.length,
      overall: avg((s) => s.overall_score),
      technical: avg((s) => s.technical_score),
      communication: avg((s) => s.communication_score),
      confidence: avg((s) => s.confidence_score),
      professionalism: avg((s) => s.professionalism_score),
    };
  };

  const toggleCompare = (id: number) => {
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length < 4
        ? [...prev, id]
        : (toast.error('Compare up to 4 candidates at once'), prev)
    );
  };

  const handleAssignSession = async (payload: {
    title: string;
    candidate_id: number;
    template_id: number | null;
    interview_type: InterviewType;
    difficulty: DifficultyLevel;
  }) => {
    setIsAssigning(true);
    try {
      const { data } = await api.post('/interviews/sessions', payload);
      toast.success('Interview assigned to candidate!');
      setSessions((prev) => [data, ...prev]);
      setAssignCandidate(null);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to assign interview');
    } finally {
      setIsAssigning(false);
    }
  };

  const filteredCandidates = candidates.filter((c) => {
    const q = searchQuery.toLowerCase();
    if (!q) return true;
    const skills = getCandidateResumes(c.id)[0]?.skills || [];
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.organization || '').toLowerCase().includes(q) ||
      skills.some((s) => s.toLowerCase().includes(q))
    );
  });

  if (loading) return <LoadingSpinner label="Loading candidate directory..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Candidate Directory &amp; Analytics</h1>
          <p className="text-sm text-gray-500">
            Review verified skills, inspect interview reports, assign mock rounds, and compare candidate performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search name, email, or skill..."
              className="input-field pl-9 w-64"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          {compareIds.length >= 2 && (
            <button onClick={() => setShowCompareModal(true)} className="btn-primary flex items-center gap-2 text-xs py-2.5">
              <BarChart3 className="h-4 w-4" /> Compare Selected ({compareIds.length})
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredCandidates.map((candidate) => {
          const topResume = getCandidateResumes(candidate.id)[0];
          const candSessions = getCandidateSessions(candidate.id);
          const metrics = getCandidateMetrics(candidate.id);
          const isSelectedForCompare = compareIds.includes(candidate.id);

          return (
            <div key={candidate.id} className={`card space-y-4 transition ${isSelectedForCompare ? 'ring-2 ring-primary-500' : 'hover:shadow-md'}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{candidate.full_name}</h3>
                  <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                    <Mail className="h-3 w-3" /> {candidate.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleCompare(candidate.id)}
                  className={`text-xs px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1 transition ${
                    isSelectedForCompare
                      ? 'bg-primary-600 text-white border-primary-600'
                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  <CheckSquare className="h-3 w-3" /> {isSelectedForCompare ? 'Selected' : 'Compare'}
                </button>
              </div>

              <div className="space-y-1 text-xs text-gray-600">
                {candidate.organization && (
                  <p className="flex items-center gap-1.5">
                    <Building className="h-3.5 w-3.5 text-gray-400" /> {candidate.organization}
                  </p>
                )}
                {candidate.phone && (
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-gray-400" /> {candidate.phone}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                <div>
                  <span className="text-gray-400 block">Sessions</span>
                  <span className="font-bold text-gray-800">{candSessions.length} ({metrics.count} scored)</span>
                </div>
                <div>
                  <span className="text-gray-400 block">Avg Overall Score</span>
                  <span className="font-bold text-primary-700">{metrics.count > 0 ? `${metrics.overall}%` : 'N/A'}</span>
                </div>
              </div>

              <div className="border-t pt-3 space-y-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Extracted Skills {topResume ? `(${topResume.skills.length})` : '(0)'}
                </p>
                {topResume && topResume.skills.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {topResume.skills.slice(0, 6).map((s, idx) => (
                      <span key={idx} className="badge-gray text-[11px]">{s}</span>
                    ))}
                    {topResume.skills.length > 6 && (
                      <span className="text-[11px] text-gray-400">+{topResume.skills.length - 6}</span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">No resume uploaded</p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setAssignCandidate(candidate)}
                  className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Assign Round
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCandidate(candidate)}
                  className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1"
                >
                  <Award className="h-3.5 w-3.5" /> Analytics &amp; Reports
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <CandidateDetailsModal
        candidate={selectedCandidate}
        resumes={selectedCandidate ? getCandidateResumes(selectedCandidate.id) : []}
        sessions={selectedCandidate ? getCandidateSessions(selectedCandidate.id) : []}
        onClose={() => setSelectedCandidate(null)}
        onDownloadReport={(id) => downloadSessionReport(id, 'html', 'Report downloaded!')}
      />

      <CandidateCompareModal
        open={showCompareModal}
        candidates={candidates.filter((c) => compareIds.includes(c.id))}
        getMetrics={getCandidateMetrics}
        getSkills={(id) => getCandidateResumes(id)[0]?.skills || []}
        onClose={() => setShowCompareModal(false)}
      />

      <AssignSessionModal
        candidate={assignCandidate}
        templates={templates}
        isAssigning={isAssigning}
        onClose={() => setAssignCandidate(null)}
        onAssign={handleAssignSession}
      />
    </div>
  );
}
