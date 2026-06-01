import { useMemo, useState } from 'react'
import { Target, Plus, Trash2, ExternalLink, Edit3, X, Search, Globe } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { uid, formatDate } from '../lib/utils.js'

const PLATFORMS = ['HackerOne', 'Bugcrowd', 'Intigriti', 'YesWeHack', 'Synack', 'Self-hosted', 'Private', 'Other']
const STATUSES  = ['Active', 'Paused', 'Archived']

const PHASES = [
  { id: 'recon',   label: 'Recon' },
  { id: 'enum',    label: 'Enum' },
  { id: 'exploit', label: 'Exploit' },
  { id: 'post',    label: 'Post' },
  { id: 'report',  label: 'Report' },
]
const PHASE_STATUS = ['not_started', 'in_progress', 'done']
const PHASE_CLS = {
  not_started: 'bg-slate-700/40 border-slate-600/30',
  in_progress: 'bg-yellow-500/20 border-yellow-500/30',
  done:        'bg-green-500/25 border-green-500/30',
}
const PHASE_DOT = {
  not_started: 'bg-slate-600',
  in_progress: 'bg-yellow-400',
  done:        'bg-green-400',
}

const emptyPhases = { recon: 'not_started', enum: 'not_started', exploit: 'not_started', post: 'not_started', report: 'not_started' }

const emptyForm = {
  id: '',
  name: '',
  platform: 'HackerOne',
  url: '',
  status: 'Active',
  scopeIn: '',
  scopeOut: '',
  notes: '',
  phases: emptyPhases,
  createdAt: '',
  updatedAt: ''
}

function PhaseBar({ phases = {} }) {
  const p = { ...emptyPhases, ...phases }
  const done = PHASES.filter(ph => p[ph.id] === 'done').length
  const pct = Math.round((done / PHASES.length) * 100)
  return (
    <div className="space-y-1">
      <div className="flex gap-1">
        {PHASES.map(ph => (
          <div
            key={ph.id}
            title={`${ph.label}: ${p[ph.id].replace('_', ' ')}`}
            className={`flex-1 h-1.5 rounded-full border transition-colors ${PHASE_CLS[p[ph.id]] || PHASE_CLS.not_started}`}
          >
            <div className={`h-full w-full rounded-full ${p[ph.id] === 'done' ? 'bg-green-400/80' : p[ph.id] === 'in_progress' ? 'bg-yellow-400/60' : ''}`} />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-[9px] text-slate-600">
        <span>{PHASES.map(ph => ph.label).join(' · ')}</span>
        <span>{pct}% completo</span>
      </div>
    </div>
  )
}

export default function Targets() {
  const [targets, setTargets] = useLocalStorage('pa::targets', [])
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null) // form object or null

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return targets
    return targets.filter((t) =>
      [t.name, t.platform, t.url, t.scopeIn, t.scopeOut].some((v) =>
        (v || '').toLowerCase().includes(q)
      )
    )
  }, [targets, query])

  function startNew() {
    setEditing({ ...emptyForm, phases: { ...emptyPhases } })
  }

  function save() {
    if (!editing.name.trim()) {
      alert('O nome do alvo é obrigatório.')
      return
    }
    const now = new Date().toISOString()
    if (editing.id) {
      setTargets((prev) => prev.map((t) => (t.id === editing.id ? { ...editing, updatedAt: now } : t)))
    } else {
      const newItem = { ...editing, id: uid('tgt'), createdAt: now, updatedAt: now }
      setTargets((prev) => [newItem, ...prev])
    }
    setEditing(null)
  }

  function remove(id) {
    if (!confirm('Remover este alvo? Os findings ligados a ele permanecerão.')) return
    setTargets((prev) => prev.filter((t) => t.id !== id))
  }

  return (
    <>
      <PageHeader
        icon={Target}
        title="Targets / Escopo"
        subtitle="Programas de bug bounty e ambientes de pentest sob teste"
        actions={
          <button onClick={startNew} className="btn-primary">
            <Plus size={16} /> Novo alvo
          </button>
        }
      />

      <div className="card p-4 mb-4">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            className="input pl-9"
            placeholder="Buscar por nome, plataforma, escopo..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card p-10 text-center">
          <Globe className="mx-auto mb-3 text-slate-500" size={32} />
          <div className="text-slate-300">
            {targets.length === 0
              ? 'Nenhum alvo cadastrado ainda. Adicione seu primeiro programa de bug bounty ou ambiente de pentest.'
              : 'Nenhum alvo corresponde à busca.'}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map((t) => (
            <div key={t.id} className="card p-4 hover:border-cyber-accent/40 transition-colors">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-slate-100 truncate">{t.name}</h3>
                    <span className="chip">{t.platform}</span>
                  </div>
                  {t.url && (
                    <a href={t.url} target="_blank" rel="noopener noreferrer" className="text-xs text-cyber-accent inline-flex items-center gap-1 mt-1 hover:underline">
                      {t.url} <ExternalLink size={10} />
                    </a>
                  )}
                </div>
                <span className={
                  'badge ' +
                  (t.status === 'Active'
                    ? 'bg-green-700/20 text-green-300 border border-green-700/40'
                    : t.status === 'Paused'
                      ? 'bg-yellow-700/20 text-yellow-300 border border-yellow-700/40'
                      : 'bg-slate-700/30 text-slate-400 border border-slate-600/40')
                }>{t.status}</span>
              </div>

{t.scopeIn && (
                <div className="text-xs mb-1">
                  <span className="text-green-400 font-medium">In-scope:</span>{' '}
                  <span className="text-slate-300">{truncate(t.scopeIn, 120)}</span>
                </div>
              )}
              {t.scopeOut && (
                <div className="text-xs mb-3">
                  <span className="text-red-400 font-medium">Out-of-scope:</span>{' '}
                  <span className="text-slate-300">{truncate(t.scopeOut, 120)}</span>
                </div>
              )}

              <div className="mb-2">
                <PhaseBar phases={t.phases} />
              </div>

              <div className="flex items-center justify-between border-t border-cyber-border pt-2 mt-2">
                <span className="text-[10px] text-slate-500">Atualizado {formatDate(t.updatedAt)}</span>
                <div className="flex items-center gap-1">
                  <button onClick={() => setEditing({ ...emptyForm, ...t, phases: { ...emptyPhases, ...(t.phases || {}) } })} className="btn-ghost text-xs"><Edit3 size={13} /></button>
                  <button onClick={() => remove(t.id)} className="btn-ghost text-xs text-red-400 hover:bg-red-500/10"><Trash2 size={13} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <Modal onClose={() => setEditing(null)} title={editing.id ? 'Editar alvo' : 'Novo alvo'}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="label">Nome *</label>
              <input className="input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Ex.: Acme Corp" />
            </div>
            <div>
              <label className="label">Plataforma</label>
              <select className="input" value={editing.platform} onChange={(e) => setEditing({ ...editing, platform: e.target.value })}>
                {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="label">URL do programa</label>
              <input className="input" value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })} placeholder="https://hackerone.com/acme" />
            </div>
            <div>
              <label className="label">Status</label>
              <select className="input" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
<div className="md:col-span-2">
              <label className="label">In-scope</label>
              <textarea className="input min-h-[80px] font-mono text-xs" value={editing.scopeIn} onChange={(e) => setEditing({ ...editing, scopeIn: e.target.value })} placeholder="*.acme.com, api.acme.com, mobile apps..." />
            </div>
            <div className="md:col-span-2">
              <label className="label">Out-of-scope</label>
              <textarea className="input min-h-[80px] font-mono text-xs" value={editing.scopeOut} onChange={(e) => setEditing({ ...editing, scopeOut: e.target.value })} placeholder="staging.acme.com, third-party services..." />
            </div>
            <div className="md:col-span-2">
              <label className="label">Notas</label>
              <textarea className="input min-h-[100px]" value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} placeholder="Política de disclosure, regras especiais, contatos..." />
            </div>
            <div className="md:col-span-2">
              <label className="label">Fases do Pentest</label>
              <div className="grid grid-cols-5 gap-2">
                {PHASES.map(ph => {
                  const cur = (editing.phases || {})[ph.id] || 'not_started'
                  const next = { not_started: 'in_progress', in_progress: 'done', done: 'not_started' }[cur]
                  return (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setEditing(prev => ({ ...prev, phases: { ...emptyPhases, ...(prev.phases || {}), [ph.id]: next } }))}
                      className={`flex flex-col items-center gap-1.5 p-2 rounded-md border text-xs transition-colors ${PHASE_CLS[cur]}`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${PHASE_DOT[cur]}`} />
                      <span className="text-slate-300 font-medium">{ph.label}</span>
                      <span className="text-[9px] text-slate-500 capitalize">{cur.replace('_', ' ')}</span>
                    </button>
                  )
                })}
              </div>
              <div className="mt-2">
                <PhaseBar phases={editing.phases} />
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-5">
            <button onClick={() => setEditing(null)} className="btn-secondary">Cancelar</button>
            <button onClick={save} className="btn-primary">Salvar</button>
          </div>
        </Modal>
      )}
    </>
  )
}

function truncate(str, n) {
  if (!str) return ''
  return str.length > n ? str.slice(0, n) + '…' : str
}

function Modal({ children, title, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 fade-in" onClick={onClose}>
      <div className="bg-cyber-card border border-cyber-border rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-cyber-border">
          <h3 className="font-semibold text-slate-100">{title}</h3>
          <button onClick={onClose} className="btn-ghost"><X size={16} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}
