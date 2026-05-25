import { useMemo, useState } from 'react'
import { Bug, Plus, Trash2, Edit3, X, Search, ExternalLink } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { uid, formatDate, SEVERITY, STATUS } from '../lib/utils.js'

const emptyForm = {
  id: '',
  title: '',
  targetId: '',
  targetName: '',
  severity: 'medium',
  status: 'open',
  cvss: '',
  vulnType: '',
  url: '',
  description: '',
  reproSteps: '',
  impact: '',
  remediation: '',
  references: '',
  createdAt: '',
  updatedAt: ''
}

const VULN_TYPES = [
  'XSS (Reflected)', 'XSS (Stored)', 'XSS (DOM)', 'SQL Injection', 'NoSQL Injection',
  'Command Injection', 'SSRF', 'XXE', 'IDOR', 'Broken Access Control',
  'Authentication Bypass', 'Privilege Escalation', 'CSRF', 'Open Redirect',
  'Path Traversal / LFI', 'RFI', 'File Upload', 'RCE', 'Deserialization',
  'Race Condition', 'Business Logic', 'Information Disclosure',
  'Sensitive Data Exposure', 'Misconfiguration', 'CRLF Injection',
  'SSTI', 'Subdomain Takeover', 'JWT Issue', 'OAuth Issue', 'CORS Misconfig',
  'Rate Limiting', 'GraphQL Issue', 'Cache Poisoning', 'Prototype Pollution',
  'Other'
]

export default function Findings() {
  const [findings, setFindings] = useLocalStorage('pa::findings', [])
  const [targets] = useLocalStorage('pa::targets', [])
  const [query, setQuery] = useState('')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [editing, setEditing] = useState(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return findings.filter((f) => {
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false
      if (statusFilter !== 'all' && f.status !== statusFilter) return false
      if (!q) return true
      return [f.title, f.vulnType, f.url, f.targetName, f.description].some((v) => (v || '').toLowerCase().includes(q))
    }).sort((a, b) => {
      const sa = SEVERITY[a.severity]?.score ?? 0
      const sb = SEVERITY[b.severity]?.score ?? 0
      if (sb !== sa) return sb - sa
      return (b.updatedAt || '').localeCompare(a.updatedAt || '')
    })
  }, [findings, query, severityFilter, statusFilter])

  function startNew() {
    setEditing({ ...emptyForm })
  }

  function save() {
    if (!editing.title.trim()) { alert('Título é obrigatório.'); return }
    const now = new Date().toISOString()
    const target = targets.find((t) => t.id === editing.targetId)
    const targetName = target ? target.name : editing.targetName
    if (editing.id) {
      setFindings((prev) => prev.map((f) => (f.id === editing.id ? { ...editing, targetName, updatedAt: now } : f)))
    } else {
      const item = { ...editing, id: uid('fnd'), targetName, createdAt: now, updatedAt: now }
      setFindings((prev) => [item, ...prev])
    }
    setEditing(null)
  }

  function remove(id) {
    if (!confirm('Remover este finding?')) return
    setFindings((prev) => prev.filter((f) => f.id !== id))
  }

  return (
    <>
      <PageHeader
        icon={Bug}
        title="Findings"
        subtitle="Vulnerabilidades identificadas, com severidade, status e detalhes técnicos"
        actions={
          <button onClick={startNew} className="btn-primary">
            <Plus size={16} /> Novo finding
          </button>
        }
      />

      <div className="card p-4 mb-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input className="input pl-9" placeholder="Buscar..." value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="md:col-span-3">
            <select className="input" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
              <option value="all">Severidade: todas</option>
              {Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div className="md:col-span-3">
            <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">Status: todos</option>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card p-10 text-center text-slate-400">
          {findings.length === 0 ? 'Nenhum finding registrado. Comece adicionando suas descobertas.' : 'Nenhum finding corresponde aos filtros.'}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-cyber-border bg-cyber-panel/50">
                <th className="px-4 py-2 w-24">Severidade</th>
                <th className="px-4 py-2">Título</th>
                <th className="px-4 py-2">Tipo</th>
                <th className="px-4 py-2">Alvo</th>
                <th className="px-4 py-2 w-28">Status</th>
                <th className="px-4 py-2 w-32">Atualizado</th>
                <th className="px-4 py-2 w-20"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((f) => (
                <tr key={f.id} className="border-b border-cyber-border last:border-0 hover:bg-cyber-panel/30">
                  <td className="px-4 py-3"><span className={'badge ' + SEVERITY[f.severity]?.cls}>{SEVERITY[f.severity]?.label}</span></td>
                  <td className="px-4 py-3">
                    <button onClick={() => setEditing({ ...f })} className="text-slate-100 hover:text-cyber-accent text-left">
                      {f.title}
                    </button>
                    {f.url && <div className="text-xs text-cyber-accent/70 truncate max-w-md">{f.url}</div>}
                  </td>
                  <td className="px-4 py-3 text-slate-300 text-xs">{f.vulnType || '—'}</td>
                  <td className="px-4 py-3 text-slate-300 text-xs">{f.targetName || '—'}</td>
                  <td className="px-4 py-3"><span className={'badge ' + STATUS[f.status]?.color}>{STATUS[f.status]?.label}</span></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDate(f.updatedAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setEditing({ ...f })} className="btn-ghost text-xs"><Edit3 size={13} /></button>
                    <button onClick={() => remove(f.id)} className="btn-ghost text-xs text-red-400 hover:bg-red-500/10"><Trash2 size={13} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <FindingModal
          editing={editing}
          setEditing={setEditing}
          targets={targets}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}
    </>
  )
}

function FindingModal({ editing, setEditing, targets, onClose, onSave }) {
  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 fade-in" onClick={onClose}>
      <div className="bg-cyber-card border border-cyber-border rounded-lg w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-cyber-border sticky top-0 bg-cyber-card z-10">
          <h3 className="font-semibold text-slate-100">{editing.id ? 'Editar finding' : 'Novo finding'}</h3>
          <button onClick={onClose} className="btn-ghost"><X size={16} /></button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="md:col-span-2">
            <label className="label">Título *</label>
            <input className="input" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Ex.: Stored XSS no campo de comentário" />
          </div>

          <div>
            <label className="label">Alvo</label>
            <select className="input" value={editing.targetId} onChange={(e) => setEditing({ ...editing, targetId: e.target.value })}>
              <option value="">— Não vinculado —</option>
              {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Tipo de vulnerabilidade</label>
            <select className="input" value={editing.vulnType} onChange={(e) => setEditing({ ...editing, vulnType: e.target.value })}>
              <option value="">— Selecione —</option>
              {VULN_TYPES.map((v) => <option key={v}>{v}</option>)}
            </select>
          </div>

          <div>
            <label className="label">Severidade</label>
            <select className="input" value={editing.severity} onChange={(e) => setEditing({ ...editing, severity: e.target.value })}>
              {Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select className="input" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>

          <div>
            <label className="label">CVSS</label>
            <input className="input font-mono text-xs" value={editing.cvss} onChange={(e) => setEditing({ ...editing, cvss: e.target.value })} placeholder="CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H" />
          </div>
          <div>
            <label className="label">URL afetada</label>
            <input className="input" value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })} placeholder="https://app.example.com/path?param=" />
          </div>

          <div className="md:col-span-2">
            <label className="label">Descrição</label>
            <textarea className="input min-h-[80px]" value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <label className="label">Passos para reproduzir</label>
            <textarea className="input min-h-[100px] font-mono text-xs" value={editing.reproSteps} onChange={(e) => setEditing({ ...editing, reproSteps: e.target.value })} placeholder="1. Acesse...&#10;2. Envie payload...&#10;3. Observe..." />
          </div>
          <div className="md:col-span-2">
            <label className="label">Impacto</label>
            <textarea className="input min-h-[60px]" value={editing.impact} onChange={(e) => setEditing({ ...editing, impact: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <label className="label">Remediação sugerida</label>
            <textarea className="input min-h-[60px]" value={editing.remediation} onChange={(e) => setEditing({ ...editing, remediation: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <label className="label">Referências</label>
            <textarea className="input min-h-[50px] font-mono text-xs" value={editing.references} onChange={(e) => setEditing({ ...editing, references: e.target.value })} placeholder="OWASP, CWE-79, PortSwigger, etc." />
          </div>
        </div>

        <div className="px-5 py-3 border-t border-cyber-border flex justify-end gap-2 bg-cyber-card sticky bottom-0">
          <button onClick={onClose} className="btn-secondary">Cancelar</button>
          <button onClick={onSave} className="btn-primary">Salvar finding</button>
        </div>
      </div>
    </div>
  )
}
