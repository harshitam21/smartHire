import React, { useEffect, useState } from 'react';
import { Trash2, CheckCircle, XCircle, Search, Users } from 'lucide-react';
import api from '../../../lib/api';
import toast from 'react-hot-toast';
import type { User } from '../../../types';
import LoadingSpinner from '../../../components/ui/LoadingSpinner';

export default function UserManagement() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<'all' | 'candidate' | 'recruiter' | 'admin'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchUsers = async () => {
    try {
      const { data } = await api.get('/users/');
      setUsers(data);
    } catch {
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleToggleActive = async (user: User) => {
    try {
      const { data } = await api.put(`/users/${user.id}`, {
        is_active: !user.is_active
      });
      toast.success(`User ${data.is_active ? 'activated' : 'deactivated'}`);
      setUsers(users.map(u => (u.id === user.id ? data : u)));
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to update user status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to permanently delete this user?')) return;
    try {
      await api.delete(`/users/${id}`);
      toast.success('User deleted');
      setUsers(users.filter(u => u.id !== id));
    } catch {
      toast.error('Failed to delete user');
    }
  };

  const filteredUsers = users.filter(u => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const text = `${u.full_name} ${u.email} ${u.organization || ''}`.toLowerCase();
    const matchesSearch = !searchQuery.trim() || text.includes(searchQuery.toLowerCase());
    return matchesRole && matchesSearch;
  });

  if (loading) return <LoadingSpinner label="Loading users..." />;

  return (
    <div className="space-y-8">
      {/* Spacious Header */}
      <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <Users className="h-7 w-7 text-[#ff6b00]" />
            User &amp; Role Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Control platform access, filter accounts by role, and toggle active status.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 text-xs font-semibold">
          <span className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700">
            Total: {users.length}
          </span>
          <span className="px-3.5 py-2 rounded-xl bg-[#fff3e8] text-[#ea580c]">
            Candidates: {users.filter(u => u.role === 'candidate').length}
          </span>
          <span className="px-3.5 py-2 rounded-xl bg-purple-50 text-purple-700">
            Recruiters: {users.filter(u => u.role === 'recruiter').length}
          </span>
        </div>
      </div>

      {/* Interactive Search + Role Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, email, or organization..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="input-field pl-10"
          />
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
          {(['all', 'candidate', 'recruiter', 'admin'] as const).map(r => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                roleFilter === r ? 'bg-white text-[#ff6b00] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-5">User</th>
                <th className="py-3.5 px-5">Role</th>
                <th className="py-3.5 px-5">Organization</th>
                <th className="py-3.5 px-5">Status</th>
                <th className="py-3.5 px-5">Joined</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No users match your search or role filter.
                  </td>
                </tr>
              ) : (
                filteredUsers.map(u => (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-bold text-slate-900">{u.full_name}</p>
                      <p className="text-xs text-slate-400">{u.email}</p>
                    </td>
                    <td className="py-3.5 px-5">
                      <span
                        className={`badge text-xs uppercase font-semibold ${
                          u.role === 'admin'
                            ? 'badge-red'
                            : u.role === 'recruiter'
                            ? 'badge-purple'
                            : 'badge-blue'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-xs text-slate-500">{u.organization || '—'}</td>
                    <td className="py-3.5 px-5">
                      <button
                        onClick={() => handleToggleActive(u)}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full transition ${
                          u.is_active
                            ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                            : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                        }`}
                      >
                        {u.is_active ? (
                          <>
                            <CheckCircle className="h-3.5 w-3.5" /> Active
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5" /> Disabled
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3.5 px-5 text-xs text-slate-400">
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        onClick={() => handleDelete(u.id)}
                        className="p-2 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition"
                        title="Delete user"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
