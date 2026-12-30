import React, { useState, useEffect } from 'react';
import { Upload, FileText, Trash2, Loader2, Briefcase, GraduationCap, Code, RefreshCw } from 'lucide-react';
import api from '../../../lib/api';
import toast from 'react-hot-toast';
import type { Resume } from '../../../types';

export default function ResumeManager() {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [reparsingId, setReparsingId] = useState<number | null>(null);
  const [selectedResume, setSelectedResume] = useState<Resume | null>(null);

  const fetchResumes = async () => {
    try {
      const { data } = await api.get('/resumes/');
      setResumes(data);
      if (data.length > 0 && !selectedResume) {
        setSelectedResume(data[0]);
      }
    } catch (err: any) {
      toast.error('Failed to load resumes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResumes();
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    try {
      const { data } = await api.post('/resumes/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      toast.success(data.message || 'Resume uploaded successfully!');
      await fetchResumes();
      setSelectedResume(data.resume);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to upload resume');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this resume?')) return;
    try {
      await api.delete(`/resumes/${id}`);
      toast.success('Resume deleted');
      const updated = resumes.filter(r => r.id !== id);
      setResumes(updated);
      setSelectedResume(updated.length > 0 ? updated[0] : null);
    } catch (err: any) {
      toast.error('Failed to delete resume');
    }
  };

  const handleReparse = async (id: number) => {
    setReparsingId(id);
    try {
      const { data } = await api.post(`/resumes/${id}/reparse`);
      toast.success('Resume re-analyzed with updated AI parser');
      setResumes((prev) => prev.map((r) => (r.id === id ? data : r)));
      if (selectedResume?.id === id) setSelectedResume(data);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to re-analyze resume');
    } finally {
      setReparsingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Resume</h1>
          <p className="text-sm text-gray-500">PDF, DOCX, or TXT</p>
        </div>

        <div>
          <label className="btn-primary cursor-pointer flex items-center gap-2">
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing with AI...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Upload Resume
              </>
            )}
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={handleFileUpload}
              disabled={uploading}
            />
          </label>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center p-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
        </div>
      ) : resumes.length === 0 ? (
        <div className="card text-center py-16">
          <FileText className="h-16 w-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-gray-800">No resumes yet</h3>
          <p className="text-sm text-gray-500 max-w-md mx-auto mt-1 mb-6">
            Upload a PDF, DOCX, or TXT resume to get started.
          </p>
          <label className="btn-primary cursor-pointer inline-flex items-center gap-2">
            <Upload className="h-4 w-4" />
            Upload Your First Resume
            <input type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={handleFileUpload} />
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Resume List sidebar */}
          <div className="space-y-3 lg:col-span-1">
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Uploaded Documents</h3>
            {resumes.map(r => (
              <div
                key={r.id}
                onClick={() => setSelectedResume(r)}
                className={`p-4 rounded-xl border cursor-pointer transition flex items-center justify-between ${
                  selectedResume?.id === r.id
                    ? 'border-primary-500 bg-primary-50/50 shadow-sm'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-[#fff3e8] text-[#ff6b00] rounded-lg flex-shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{r.filename}</p>
                    <p className="text-xs text-gray-400">
                      {new Date(r.uploaded_at).toLocaleDateString()} • {(r.file_size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(r.id);
                  }}
                  className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition"
                  title="Delete resume"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Extracted Details View */}
          {selectedResume && (() => {
            const techSet = new Set(selectedResume.technologies.map((t) => t.toLowerCase()));
            const coreSkills = selectedResume.technologies.length > 0
              ? selectedResume.skills.filter((s) => !techSet.has(s.toLowerCase()))
              : selectedResume.skills;
            const totalUniqueSkills = selectedResume.technologies.length + coreSkills.length;

            return (
              <div className="lg:col-span-2 space-y-5">
                {/* Header & Executive Summary */}
                <div className="card space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 truncate">{selectedResume.filename}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {selectedResume.experience_years > 0
                          ? `${selectedResume.experience_years} yrs experience`
                          : 'Entry level'}
                        {' · '}
                        {new Date(selectedResume.uploaded_at).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      onClick={() => handleReparse(selectedResume.id)}
                      disabled={reparsingId === selectedResume.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
                      title="Re-run parser on uploaded file"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${reparsingId === selectedResume.id ? 'animate-spin' : ''}`} />
                      {reparsingId === selectedResume.id ? 'Re-analyzing...' : 'Re-analyze'}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Summary</p>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {selectedResume.summary || 'No summary extracted.'}
                    </p>
                  </div>
                </div>

                {/* Deduplicated Tech Stack & Core Skills */}
                <div className="card space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                      <Code className="h-4 w-4 text-[#ff6b00]" />
                      Skills &amp; Stack
                    </div>
                    <span className="text-xs font-semibold text-slate-400">{totalUniqueSkills} extracted</span>
                  </div>

                  {selectedResume.technologies.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Technologies
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {selectedResume.technologies.map((tech, i) => (
                          <span key={i} className="badge-blue text-xs px-2.5 py-1 font-medium">
                            {tech}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {coreSkills.length > 0 && (
                    <div className={selectedResume.technologies.length > 0 ? 'pt-3 border-t border-slate-100 space-y-2' : 'space-y-2'}>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Core Competencies
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {coreSkills.map((skill, i) => (
                          <span key={i} className="badge-gray text-xs px-2.5 py-1 font-medium">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Experience */}
                <div className="card space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                      <Briefcase className="h-4 w-4 text-emerald-600" />
                      Experience
                    </div>
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                      {selectedResume.experience_years} yrs
                    </span>
                  </div>

                  {selectedResume.experience_details.length > 0 ? (
                    <div className="divide-y divide-slate-100">
                      {selectedResume.experience_details.map((d, i) => (
                        <div key={i} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-bold text-slate-900">{d.role}</p>
                              {d.company && <p className="text-xs font-medium text-slate-500">{d.company}</p>}
                            </div>
                            {d.duration && (
                              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                                {d.duration}
                              </span>
                            )}
                          </div>
                          {d.highlights && d.highlights.length > 0 && (
                            <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                              {d.highlights.map((h, hi) => (
                                <li key={hi} className="leading-snug">{h}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No formal work experience listed.</p>
                  )}
                </div>

                {/* Education */}
                <div className="card space-y-3">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-base border-b border-slate-100 pb-3">
                    <GraduationCap className="h-4 w-4 text-violet-600" />
                    Education
                  </div>
                  {selectedResume.education.length > 0 ? (
                    <div className="divide-y divide-slate-100">
                      {selectedResume.education.map((edu, i) => (
                        <div key={i} className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {edu.degree}
                              {edu.field && edu.field !== 'General Studies' ? ` — ${edu.field}` : ''}
                            </p>
                            {edu.institution && <p className="text-xs text-slate-500 mt-0.5">{edu.institution}</p>}
                          </div>
                          {edu.year && (
                            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                              {edu.year}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No formal education entries identified.</p>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}

