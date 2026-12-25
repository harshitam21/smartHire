import React, { useState } from 'react';
import { Activity, ChevronDown, Search } from 'lucide-react';

interface AuditLogTableProps {
  logs: any[];
}

export default function AuditLogTable({ logs }: AuditLogTableProps) {
  const [logSearch, setLogSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);

  const uniqueActions = Array.from(new Set(logs.map((l) => l.action).filter(Boolean)));
  const filteredLogs = logs.filter((log) => {
    const matchesAction = actionFilter === 'all' || log.action === actionFilter;
    const text = `${log.action} ${log.user_id ?? ''} ${JSON.stringify(log.details || {})} ${log.ip_address || ''}`.toLowerCase();
    return matchesAction && (!logSearch.trim() || text.includes(logSearch.toLowerCase()));
  });

  return (
    <div className="card space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-[#ff6b00]" />
          <h2 className="text-xl font-bold text-slate-900">
            System Activities &amp; Audit Logs ({filteredLogs.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search logs, user ID, IP..."
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              className="input-field pl-9 w-60 text-xs"
            />
          </div>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="input-field w-auto text-xs font-semibold"
          >
            <option value="all">All Event Types</option>
            {uniqueActions.map((act) => (
              <option key={act} value={act}>{act}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 border-b border-slate-200">
            <tr>
              <th className="py-3 px-4">Event Action</th>
              <th className="py-3 px-4">User</th>
              <th className="py-3 px-4">Payload</th>
              <th className="py-3 px-4">IP Address</th>
              <th className="py-3 px-4">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400">
                  No matching activity logs found.
                </td>
              </tr>
            ) : (
              filteredLogs.map((log) => {
                const isOpen = expandedLogId === log.id;
                return (
                  <React.Fragment key={log.id}>
                    <tr
                      onClick={() => setExpandedLogId(isOpen ? null : log.id)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        <span className="badge-purple text-xs">{log.action}</span>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700">
                        {log.user_id ? `User #${log.user_id}` : 'System'}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-500 max-w-xs truncate">
                        <span className="inline-flex items-center gap-1.5">
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180 text-[#ff6b00]' : ''}`} />
                          {JSON.stringify(log.details)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-400">{log.ip_address || '127.0.0.1'}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">{new Date(log.created_at).toLocaleString()}</td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-slate-50/70">
                        <td colSpan={5} className="px-6 py-3">
                          <pre className="text-xs font-mono text-slate-700 bg-white border border-slate-200 rounded-xl p-3 overflow-x-auto">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
