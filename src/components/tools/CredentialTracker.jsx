import { useState, useMemo } from 'react'
import { KeyRound, Plus, Trash2, Copy, Eye, EyeOff, Filter, Check } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'

const CRED_TYPES = ['Password', 'Hash', 'API Key', 'Token', 'SSH Key', 'Certificate', 'Cookie', 'Other']
const STATUSES = ['Active', 'Cracked', 'Expired', 'Revoked', 'Unknown']
const SEVERITY_COLORS = {
  Active: 'text-green-400 bg-green-500/10 border-green-500/30',
  Cracked: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
  Expired: 'text-slate-400 bg-slate-500/10 border-slate-500/30',
  Revoked: 'text-red-400 bg-red-500/10 border-red-500/30',
  Unknown: 'text-slate-500 bg-slate-600/10 border-slate-600/30',
}

function newCred() {
  return {
    id: crypto.randomUUID(),
    type: 'Password',
    username: '',
    secret: '',
    source: '',
    target: '',
    status: 'Active',
    notes: '',
    createdAt: new Date().toISOString(),
  }
}

function CopiedBadge() {
  return <span className="text-[10px] text-green-400 ml-1">copied!</span>
}

export default function CredentialTracker() {
  const [creds, setCreds] = useLocalStorage('pa::credentials', [])
  const [form, setForm] = useState(null)
  const [revealed, setRevealed] = useState(new Set())
  const [copied, setCopied] = useState(null)
  const [filter, setFilter] = useState({ type: '', status: '', search: '' })
  const [showFilters, setShowFilters] = useState(false)

  const filtered = useMemo(() => {
    return creds.filter(c => {
      if (filter.type && c.type !== filter.type) return false
      if (filter.status && c.status !== filter.status) return false
      if (filter.search) {
        const q = filter.search.toLowerCase()
        return (
          c.username?.toLowerCase().includes(q) ||
          c.source?.toLowerCase().includes(q) ||
          c.target?.toLowerCase().includes(q) ||
          c.notes?.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [creds, filter])

  const stats = useMemo(() => {
    const byStatus = {}
    creds.forEach(c => { byStatus[c.status] = (byStatus[c.status] || 0) + 1 })
    return byStatus
  }, [creds])

  const handleSave = () => {
    if (!form) return
    if (form._editing) {
      const { _editing, ...data } = form
      setCreds(creds.map(c => c.id === data.id ? data : c))
    } else {
      setCreds([...creds, form])
    }
    setForm(null)
  }

  const handleDelete = (id) => {
    setCreds(creds.filter(c => c.id !== id))
  }

  const handleCopy = (text, id) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(id)
      setTimeout(() => setCopied(null), 1500)
    })
  }

  const toggleReveal = (id) => {
    const next = new Set(revealed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setRevealed(next)
  }

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <KeyRound size={18} className="text-cyber-accent" />
            <h2 className="text-sm font-semibold text-slate-200">Credential Tracker</h2>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-1 px-3 py-1.5 text-xs rounded-md border transition-colors ${
                showFilters || filter.type || filter.status || filter.search
                  ? 'border-cyber-accent text-cyber-accent bg-cyber-accent/10'
                  : 'border-cyber-border text-slate-400 hover:border-cyber-accent/30'
              }`}
            >
              <Filter size={12} />
              Filter
            </button>
            <button
              onClick={() => setForm(newCred())}
              className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Plus size={13} />
              Add Credential
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
          {STATUSES.map(s => (
            <div key={s} className={`rounded-md border px-3 py-2 text-center ${SEVERITY_COLORS[s]}`}>
              <div className="text-lg font-bold">{stats[s] || 0}</div>
              <div className="text-[10px] opacity-80">{s}</div>
            </div>
          ))}
        </div>

        {showFilters && (
          <div className="mb-4 p-3 bg-cyber-panel border border-cyber-border rounded-md grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              placeholder="Search username, source, target..."
              value={filter.search}
              onChange={e => setFilter({ ...filter, search: e.target.value })}
              className="bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600"
            />
            <select
              value={filter.type}
              onChange={e => setFilter({ ...filter, type: e.target.value })}
              className="bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200"
            >
              <option value="">All types</option>
              {CRED_TYPES.map(t => <option key={t}>{t}</option>)}
            </select>
            <select
              value={filter.status}
              onChange={e => setFilter({ ...filter, status: e.target.value })}
              className="bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200"
            >
              <option value="">All statuses</option>
              {STATUSES.map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-sm">
            {creds.length === 0 ? 'No credentials tracked yet. Add your first finding.' : 'No results match the current filters.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-500 border-b border-cyber-border">
                  <th className="text-left py-2 pr-3 font-medium">Type</th>
                  <th className="text-left py-2 pr-3 font-medium">Username / Identifier</th>
                  <th className="text-left py-2 pr-3 font-medium">Secret</th>
                  <th className="text-left py-2 pr-3 font-medium">Source</th>
                  <th className="text-left py-2 pr-3 font-medium">Target</th>
                  <th className="text-left py-2 pr-3 font-medium">Status</th>
                  <th className="text-left py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyber-border/40">
                {filtered.map(c => (
                  <tr key={c.id} className="hover:bg-cyber-panel/30 transition-colors group">
                    <td className="py-2.5 pr-3">
                      <span className="px-1.5 py-0.5 bg-cyber-panel border border-cyber-border rounded text-[10px] text-slate-300">
                        {c.type}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-200 font-mono max-w-[140px] truncate">
                      {c.username || <span className="text-slate-600 italic">—</span>}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-slate-300 max-w-[120px] truncate">
                          {c.secret
                            ? revealed.has(c.id)
                              ? c.secret
                              : '•'.repeat(Math.min(c.secret.length, 12))
                            : <span className="text-slate-600 italic text-[10px]">—</span>
                          }
                        </span>
                        {c.secret && (
                          <>
                            <button
                              onClick={() => toggleReveal(c.id)}
                              className="text-slate-500 hover:text-slate-300 transition-colors"
                            >
                              {revealed.has(c.id) ? <EyeOff size={11} /> : <Eye size={11} />}
                            </button>
                            <button
                              onClick={() => handleCopy(c.secret, `secret-${c.id}`)}
                              className="text-slate-500 hover:text-cyber-accent transition-colors"
                            >
                              {copied === `secret-${c.id}` ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-400 max-w-[120px] truncate" title={c.source}>
                      {c.source || <span className="text-slate-600 italic">—</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-400 max-w-[120px] truncate" title={c.target}>
                      {c.target || <span className="text-slate-600 italic">—</span>}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${SEVERITY_COLORS[c.status]}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => setForm({ ...c, _editing: true })}
                          className="text-xs text-slate-400 hover:text-cyber-accent transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(c.id)}
                          className="text-slate-500 hover:text-red-400 transition-colors"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {form && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="card p-6 w-full max-w-lg space-y-4">
            <h3 className="text-sm font-semibold text-slate-200">
              {form._editing ? 'Edit Credential' : 'Add Credential'}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Type</label>
                <select
                  value={form.type}
                  onChange={e => setForm({ ...form, type: e.target.value })}
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200"
                >
                  {CRED_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={e => setForm({ ...form, status: e.target.value })}
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200"
                >
                  {STATUSES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Username / Identifier</label>
              <input
                value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
                placeholder="admin, user@corp.com, service_account..."
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Secret</label>
              <input
                value={form.secret}
                onChange={e => setForm({ ...form, secret: e.target.value })}
                placeholder="Password, hash, token value..."
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 font-mono placeholder-slate-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Source</label>
                <input
                  value={form.source}
                  onChange={e => setForm({ ...form, source: e.target.value })}
                  placeholder="Where found (file, endpoint...)"
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Target</label>
                <input
                  value={form.target}
                  onChange={e => setForm({ ...form, target: e.target.value })}
                  placeholder="What it grants access to"
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Notes</label>
              <textarea
                value={form.notes}
                onChange={e => setForm({ ...form, notes: e.target.value })}
                rows={2}
                placeholder="Additional context, related finding, cracking progress..."
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setForm(null)}
                className="px-4 py-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="btn-primary px-4 py-1.5 text-xs"
              >
                {form._editing ? 'Save Changes' : 'Add Credential'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
