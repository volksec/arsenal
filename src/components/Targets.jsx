import { useMemo, useState } from 'react'
import { Target, Plus, Trash2, ExternalLink, Edit3, X, Search, Globe } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { uid, formatDate } from '../lib/utils.js'

const PLATFORMS = ['HackerOne', 'Bugcrowd', 'Intigriti', 'YesWeHack', 'Synack', 'Self-hosted', 'Private', 'Other']
const STATUSES  = ['Active', 'Paused', 'Archived']

const emptyForm = {
  id: '',
  name: '',
  platform: 'HackerOne',
  url: '',
  status: 'Active',
  scopeIn: '',
  scopeOut: '',
  rewards: '',
  notes: '',
  createdAt: '',
  updatedAt: ''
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
    setEditing({ ...emptyForm })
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

              {t.rewards && (
                <div className="text-xs text-slate-400 mb-2"><span className="text-slate-500">Recompensa:</span> {t.rewards}</div>
              )}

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

              <div className="flex items-center justify-between border-t border-cyber-border pt-2 mt-2">
                <span className="text-[10px] text-slate-500">Atualizado {formatDate(t.updatedAt)}</span>
                <div className="flex items-center gap-1">
                  <button onClick={() => setEditing({ ...t })} className="btn-ghost text-xs"><Edit3 size={13} /></button>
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
            <div>
              <label className="label">Faixa de recompensa</label>
              <input className="input" value={editing.rewards} onChange={(e) => setEditing({ ...editing, rewards: e.target.value })} placeholder="$100 - $10,000" />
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
