import { useState, useEffect, useCallback } from 'react';
import {
  Users, Plus, Pencil, Trash2, Check, X, AlertTriangle,
  Loader2, ShieldCheck, User, Crown,
} from 'lucide-react';
import { api } from '../lib/api.js';

const ROLES = ['admin', 'pentester', 'viewer'];

function RoleBadge({ role }) {
  const styles = {
    admin:     'bg-purple-500/20 text-purple-400 border-purple-500/30',
    pentester: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
    viewer:    'bg-slate-500/20 text-slate-400 border-slate-500/30',
  };
  const icons = { admin: Crown, pentester: ShieldCheck, viewer: User };
  const cls = styles[role] || styles.viewer;
  const Icon = icons[role] || User;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${cls} capitalize`}>
      <Icon className="w-3 h-3" />
      {role}
    </span>
  );
}

function ActiveBadge({ active }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${
      active
        ? 'bg-green-500/20 text-green-400 border-green-500/30'
        : 'bg-slate-700/40 text-slate-500 border-slate-600/30'
    }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-green-400' : 'bg-slate-500'}`} />
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

function AddUserForm({ onSave, onCancel }) {
  const [form, setForm] = useState({ username: '', password: '', role: 'operator' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.username.trim() || !form.password) {
      setError('Username and password are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(form);
    } catch (err) {
      setError(err.message || 'Failed to create user.');
      setSaving(false);
    }
  }

  return (
    <tr className="bg-cyber-accent/5 border-y border-cyber-accent/20 animate-fade-in">
      <td colSpan={5} className="px-4 py-3">
        <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label text-xs">Username</label>
            <input
              className="input text-sm py-1.5"
              value={form.username}
              onChange={(e) => set('username', e.target.value)}
              placeholder="username"
              autoFocus
              disabled={saving}
            />
          </div>
          <div>
            <label className="label text-xs">Password</label>
            <input
              className="input text-sm py-1.5"
              type="password"
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
              placeholder="••••••••"
              disabled={saving}
            />
          </div>
          <div>
            <label className="label text-xs">Role</label>
            <select
              className="input text-sm py-1.5"
              value={form.role}
              onChange={(e) => set('role', e.target.value)}
              disabled={saving}
            >
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          {error && (
            <p className="text-red-400 text-xs w-full">{error}</p>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button type="button" className="btn-ghost text-sm py-1.5 flex items-center gap-1" onClick={onCancel} disabled={saving}>
              <X className="w-4 h-4" /> Cancel
            </button>
            <button type="submit" className="btn-primary text-sm py-1.5 flex items-center gap-1" disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Create User
            </button>
          </div>
        </form>
      </td>
    </tr>
  );
}

function EditRow({ user, onSave, onCancel }) {
  const [form, setForm] = useState({
    username: user.username,
    password: '',
    role:     user.role,
    active:   user.active !== false,
  });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const payload = {
      username: form.username,
      role:     form.role,
      active:   form.active,
    };
    if (form.password) payload.password = form.password;
    try {
      await onSave(payload);
    } catch (err) {
      setError(err.message || 'Failed to update user.');
      setSaving(false);
    }
  }

  return (
    <tr className="bg-cyber-accent/5 border-y border-cyber-accent/20 animate-fade-in">
      <td colSpan={5} className="px-4 py-3">
        <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label text-xs">Username</label>
            <input
              className="input text-sm py-1.5"
              value={form.username}
              onChange={(e) => set('username', e.target.value)}
              disabled={saving}
            />
          </div>
          <div>
            <label className="label text-xs">New Password</label>
            <input
              className="input text-sm py-1.5"
              type="password"
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
              placeholder="Leave blank to keep"
              disabled={saving}
            />
          </div>
          <div>
            <label className="label text-xs">Role</label>
            <select
              className="input text-sm py-1.5"
              value={form.role}
              onChange={(e) => set('role', e.target.value)}
              disabled={saving}
            >
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="label text-xs">Active</label>
            <select
              className="input text-sm py-1.5"
              value={form.active ? 'true' : 'false'}
              onChange={(e) => set('active', e.target.value === 'true')}
              disabled={saving}
            >
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>
          {error && <p className="text-red-400 text-xs w-full">{error}</p>}
          <div className="flex items-center gap-2 ml-auto">
            <button type="button" className="btn-ghost text-sm py-1.5 flex items-center gap-1" onClick={onCancel} disabled={saving}>
              <X className="w-4 h-4" /> Cancel
            </button>
            <button type="submit" className="btn-primary text-sm py-1.5 flex items-center gap-1" disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Save
            </button>
          </div>
        </form>
      </td>
    </tr>
  );
}

export default function UserManagement({ currentUser }) {
  const [users,    setUsers]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [adding,   setAdding]   = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [successMsg, setSuccessMsg] = useState('');

  const fetchUsers = useCallback(async () => {
    try {
      const data = await api.getUsers();
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  function flash(msg) {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 3000);
  }

  async function handleCreate(data) {
    await api.createUser(data);
    setAdding(false);
    flash('User created successfully.');
    await fetchUsers();
  }

  async function handleUpdate(id, data) {
    await api.updateUser(id, data);
    setEditingId(null);
    flash('User updated successfully.');
    await fetchUsers();
  }

  async function handleDelete(user) {
    if (user.id === currentUser?.id) {
      alert("You can't delete your own account.");
      return;
    }
    if (!confirm(`Delete user "${user.username}"? This action cannot be undone.`)) return;
    try {
      await api.deleteUser(user.id);
      flash(`User "${user.username}" deleted.`);
      await fetchUsers();
    } catch (err) {
      setError(err.message || 'Failed to delete user.');
    }
  }

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Users className="w-6 h-6 text-cyber-accent" />
          <h1 className="text-xl font-bold text-slate-100">User Management</h1>
        </div>
        <button
          className="btn-primary flex items-center gap-1.5 text-sm"
          onClick={() => { setAdding(true); setEditingId(null); }}
          disabled={adding}
        >
          <Plus className="w-4 h-4" />
          Add User
        </button>
      </div>

      {/* Feedback */}
      {successMsg && (
        <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-lg px-4 py-3 animate-fade-in">
          <Check className="w-4 h-4 text-green-400" />
          <span className="text-green-400 text-sm">{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
          <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <span className="text-red-400 text-sm">{error}</span>
        </div>
      )}

      {/* Table */}
      <div className="card border border-cyber-border overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Carregando...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-cyber-border text-left text-xs text-slate-500">
                  <th className="px-4 py-3 font-medium">Username</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyber-border/50">
                {adding && (
                  <AddUserForm
                    onSave={handleCreate}
                    onCancel={() => setAdding(false)}
                  />
                )}
                {users.map((user) => (
                  editingId === user.id ? (
                    <EditRow
                      key={user.id}
                      user={user}
                      onSave={(data) => handleUpdate(user.id, data)}
                      onCancel={() => setEditingId(null)}
                    />
                  ) : (
                    <tr
                      key={user.id}
                      className={`hover:bg-cyber-card/50 transition-colors ${
                        user.id === currentUser?.id ? 'bg-cyber-accent/3' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-200">{user.username}</span>
                          {user.id === currentUser?.id && (
                            <span className="text-xs text-cyber-accent bg-cyber-accent/10 border border-cyber-accent/20 px-1.5 py-0.5 rounded-full">you</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3"><RoleBadge role={user.role} /></td>
                      <td className="px-4 py-3"><ActiveBadge active={user.active !== false} /></td>
                      <td className="px-4 py-3 text-slate-500 text-xs">
                        {user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            className="btn-ghost p-1.5 text-slate-400 hover:text-slate-200"
                            onClick={() => { setEditingId(user.id); setAdding(false); }}
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            className="btn-ghost p-1.5 text-slate-500 hover:text-red-400 disabled:opacity-30"
                            onClick={() => handleDelete(user)}
                            disabled={user.id === currentUser?.id}
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                ))}
                {users.length === 0 && !adding && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-slate-600">
                      <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      <p className="text-sm">No users found.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
