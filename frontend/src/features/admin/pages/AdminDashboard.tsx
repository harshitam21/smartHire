import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, FileText, ShieldAlert, Sliders, Users, Video } from 'lucide-react';
import api from '../../../lib/api';
import toast from 'react-hot-toast';
import LoadingSpinner from '../../../components/ui/LoadingSpinner';
import MetricCard from '../../../components/ui/MetricCard';
import AuditLogTable from '../components/AuditLogTable';
import type { PlatformMetrics } from '../../../types';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [metRes, logsRes] = await Promise.all([api.get('/admin/metrics'), api.get('/admin/audit-logs')]);
        setMetrics(metRes.data);
        setAuditLogs(logsRes.data);
      } catch {
        toast.error('Failed to load admin telemetry');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <LoadingSpinner label="Loading platform telemetry..." />;

  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-[#3a1f0d] rounded-3xl p-8 text-white shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 bg-white/10 px-3 py-1 rounded-full text-xs uppercase tracking-widest text-orange-300 font-semibold">
            <ShieldAlert className="h-4 w-4 text-[#ff6b00]" /> Root Governance
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Platform Administration &amp; Telemetry</h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Monitor platform security events, manage accounts across roles, and configure evaluation rubric weights.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/admin/users"
            className="bg-white/10 hover:bg-white/20 text-white text-sm font-semibold px-5 py-2.5 rounded-xl border border-white/20 transition inline-flex items-center gap-2"
          >
            <Users className="h-4 w-4" /> Manage Users
          </Link>
          <Link
            to="/admin/settings"
            className="bg-white text-slate-900 hover:bg-slate-100 text-sm font-bold px-5 py-2.5 rounded-xl shadow transition inline-flex items-center gap-2"
          >
            <Sliders className="h-4 w-4" /> System Settings
          </Link>
        </div>
      </div>

      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
          <MetricCard
            icon={Users}
            iconBgClass="bg-[#fff3e8] text-[#ff6b00]"
            label="Total Users"
            value={metrics.users.total}
            subtitle={`${metrics.users.candidates} candidates • ${metrics.users.recruiters} recruiters`}
            onClick={() => navigate('/admin/users')}
          />
          <MetricCard
            icon={FileText}
            iconBgClass="bg-[#f0ecff] text-violet-600"
            label="Resumes"
            value={metrics.resumes.total}
            subtitle="Skills extracted & indexed"
          />
          <MetricCard
            icon={Video}
            iconBgClass="bg-emerald-50 text-emerald-600"
            label="Mock Sessions"
            value={metrics.interviews.total_sessions}
            subtitle={`${metrics.interviews.total_templates} active templates`}
          />
          <MetricCard
            icon={Activity}
            iconBgClass="bg-amber-50 text-amber-600"
            label="Audit Trail"
            value={metrics.system.audit_logs_count}
            subtitle="Tracked security events"
          />
        </div>
      )}

      <AuditLogTable logs={auditLogs} />
    </div>
  );
}
