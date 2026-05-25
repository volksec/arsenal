import { useState, useEffect, useRef, useCallback } from 'react'
import {
  RefreshCw, Upload, Download, FileJson, Archive, ArrowUpDown,
  CheckCircle2, XCircle, AlertTriangle, Loader2, ChevronDown,
  ChevronRight, Eye, EyeOff, Plus, Trash2, ArrowRight,
  GitMerge, GitPullRequest, Send, Wifi, WifiOff, FileText,
  Layers, Copy, Check, Search, Filter, X, Info, Sparkles,
  Settings, ExternalLink
} from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { uid, formatDate, SEVERITY, STATUS } from '../lib/utils.js'

// ── Constants ──────────────────────────────────────────────────────────────────

const BASE = typeof window !== 'undefined' && window.location.port === '5173'
  ? 'http://localhost:5000'
  : ''

const TABS = [
  { id: 'import',    label: 'Import',     icon: Upload },
  { id: 'export',    label: 'Export',     icon: Download },
  { id: 'sync',      label: 'Sync',       icon: ArrowUpDown },
  { id: 'templates', label: 'Templates',  icon: Sparkles },
]

const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info']

// ── Helpers ────────────────────────────────────────────────────────────────────

function getToken() {
  return localStorage.getItem('pa::auth::token')
}

function readFindings() {
  try { return JSON.parse(localStorage.getItem('pa::findings') || '[]') } catch { return [] }
}

function writeFindings(findings) {
  localStorage.setItem('pa::findings', JSON.stringify(findings))
  window.dispatchEvent(new Event('storage'))
}

function notifyStorage() {
  window.dispatchEvent(new Event('storage'))
}

async function apiGet(path) {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.detail || data.message || `HTTP ${res.status}`)
  return data
}

async function apiPost(path, body) {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.detail || data.message || `HTTP ${res.status}`)
  return data
}

async function apiPut(path, body) {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.detail || data.message || `HTTP ${res.status}`)
  return data
}

async function apiPostForm(path, formData) {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.detail || data.message || `HTTP ${res.status}`)
  return data
}

async function apiPostBlob(path, body) {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.detail || data.message || `HTTP ${res.status}`)
  }
  return res.blob()
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function downloadJson(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })
  downloadBlob(blob, filename)
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

// Merge imported PA findings into localStorage
function mergeFindings(incoming) {
  const existing = readFindings()
  let added = 0
  let updated = 0
  const result = [...existing]
  for (const f of incoming) {
    if (f.sysreptor_id) {
      const idx = result.findIndex(e => e.sysreptor_id === f.sysreptor_id)
      if (idx >= 0) {
        result[idx] = { ...result[idx], ...f, updatedAt: new Date().toISOString() }
        updated++
        continue
      }
    }
    // also try matching by id
    const idIdx = result.findIndex(e => e.id === f.id)
    if (idIdx >= 0) {
      result[idIdx] = { ...result[idIdx], ...f, updatedAt: new Date().toISOString() }
      updated++
    } else {
      result.push({ ...f, id: f.id || uid('f'), createdAt: f.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() })
      added++
    }
  }
  writeFindings(result)
  return { added, updated }
}

// ── Toast ──────────────────────────────────────────────────────────────────────

function useToast() {
  const [toasts, setToasts] = useState([])

  const addToast = useCallback((message, type = 'success') => {
    const id = uid('toast')
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500)
  }, [])

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  return { toasts, addToast, removeToast }
}

function ToastContainer({ toasts, onRemove }) {
  if (!toasts.length) return null
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`fade-in flex items-center gap-2 px-4 py-3 rounded-lg shadow-xl text-sm font-medium pointer-events-auto border
            ${t.type === 'success' ? 'bg-green-900/90 border-green-700/60 text-green-200' : ''}
            ${t.type === 'error'   ? 'bg-red-900/90 border-red-700/60 text-red-200' : ''}
            ${t.type === 'info'    ? 'bg-cyan-900/90 border-cyan-700/60 text-cyan-200' : ''}
            ${t.type === 'warning' ? 'bg-yellow-900/90 border-yellow-700/60 text-yellow-200' : ''}
          `}
        >
          {t.type === 'success' && <CheckCircle2 size={15} />}
          {t.type === 'error'   && <XCircle size={15} />}
          {t.type === 'warning' && <AlertTriangle size={15} />}
          {t.type === 'info'    && <Info size={15} />}
          <span>{t.message}</span>
          <button onClick={() => onRemove(t.id)} className="ml-1 opacity-60 hover:opacity-100">
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  )
}

// ── Severity Badge ─────────────────────────────────────────────────────────────

function SeverityBadge({ severity }) {
  const s = SEVERITY[severity] || SEVERITY.info
  return (
    <span className={`badge ${s.cls} text-xs`}>{s.label}</span>
  )
}

function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.open
  return (
    <span className={`badge border ${s.color} text-xs`}>{s.label}</span>
  )
}

// ── Skeleton ───────────────────────────────────────────────────────────────────

function Skeleton({ lines = 3 }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-4 bg-cyber-border/60 rounded animate-pulse" style={{ width: `${70 + (i % 3) * 10}%` }} />
      ))}
    </div>
  )
}

// ── Warnings Box ───────────────────────────────────────────────────────────────

function WarningsBox({ warnings }) {
  const [open, setOpen] = useState(false)
  if (!warnings || warnings.length === 0) return null
  return (
    <div className="border border-yellow-700/40 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-yellow-300 bg-yellow-900/20 hover:bg-yellow-900/30 transition-colors"
      >
        <AlertTriangle size={14} />
        <span className="font-medium">{warnings.length} aviso{warnings.length !== 1 ? 's' : ''}</span>
        {open ? <ChevronDown size={14} className="ml-auto" /> : <ChevronRight size={14} className="ml-auto" />}
      </button>
      {open && (
        <ul className="px-3 py-2 space-y-1 bg-yellow-950/20">
          {warnings.map((w, i) => (
            <li key={i} className="text-xs text-yellow-200/70 flex gap-2">
              <span className="text-yellow-600 mt-0.5 shrink-0">•</span>
              {w}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ── Findings Preview Table ─────────────────────────────────────────────────────

function FindingsPreviewTable({ findings, checked, onToggle, onToggleAll }) {
  const allChecked = findings.length > 0 && findings.every(f => checked.has(f.id || f.title))
  return (
    <div className="border border-cyber-border rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-cyber-panel">
          <tr>
            <th className="px-3 py-2 text-left w-8">
              <input
                type="checkbox"
                checked={allChecked}
                onChange={() => onToggleAll()}
                className="accent-cyber-accent"
              />
            </th>
            <th className="px-3 py-2 text-left text-slate-400 font-medium">Título</th>
            <th className="px-3 py-2 text-left text-slate-400 font-medium w-24">Severidade</th>
            <th className="px-3 py-2 text-left text-slate-400 font-medium w-28">Status</th>
          </tr>
        </thead>
        <tbody>
          {findings.map((f, i) => {
            const key = f.id || f.title || i
            return (
              <tr key={key} className="border-t border-cyber-border hover:bg-cyber-panel/50 transition-colors">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={checked.has(key)}
                    onChange={() => onToggle(key)}
                    className="accent-cyber-accent"
                  />
                </td>
                <td className="px-3 py-2 text-slate-200 font-medium truncate max-w-xs">{f.title}</td>
                <td className="px-3 py-2"><SeverityBadge severity={f.severity} /></td>
                <td className="px-3 py-2"><StatusBadge status={f.status} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── Import Results ─────────────────────────────────────────────────────────────

function ImportResults({ result, onMerge }) {
  const findings = result?.findings || []
  const [checked, setChecked] = useState(() => new Set(findings.map((f, i) => f.id || f.title || i)))

  useEffect(() => {
    setChecked(new Set(findings.map((f, i) => f.id || f.title || i)))
  }, [result])

  const toggle = (key) => setChecked(prev => {
    const next = new Set(prev)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })

  const toggleAll = () => {
    const keys = findings.map((f, i) => f.id || f.title || i)
    setChecked(prev => prev.size === keys.length ? new Set() : new Set(keys))
  }

  const selectedFindings = findings.filter((f, i) => checked.has(f.id || f.title || i))

  if (!findings.length) return (
    <div className="text-sm text-slate-500 italic text-center py-4">Nenhum finding encontrado no resultado.</div>
  )

  return (
    <div className="space-y-3 fade-in">
      <div className="flex items-center gap-2">
        <CheckCircle2 size={15} className="text-green-400" />
        <span className="text-sm text-slate-300">{findings.length} finding{findings.length !== 1 ? 's' : ''} encontrado{findings.length !== 1 ? 's' : ''}</span>
      </div>
      <WarningsBox warnings={result?.warnings} />
      <FindingsPreviewTable
        findings={findings}
        checked={checked}
        onToggle={toggle}
        onToggleAll={toggleAll}
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">{checked.size} de {findings.length} selecionados</span>
        <button
          className="btn-primary text-sm"
          disabled={!checked.size}
          onClick={() => onMerge(selectedFindings)}
        >
          <GitMerge size={14} />
          Mesclar {checked.size} finding{checked.size !== 1 ? 's' : ''} no PentestArsenal
        </button>
      </div>
    </div>
  )
}

// ── Tab: Import ────────────────────────────────────────────────────────────────

function ImportTab({ addToast, connected }) {
  const [method, setMethod] = useState('file')
  const [dragging, setDragging] = useState(false)
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const fileRef = useRef()

  // Pull method
  const [projects, setProjects] = useState([])
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [selectedProject, setSelectedProject] = useState('')

  // JSON paste method
  const [jsonText, setJsonText] = useState('')

  const handleMerge = useCallback((findings) => {
    const { added, updated } = mergeFindings(findings)
    addToast(`${added} adicionado${added !== 1 ? 's' : ''}, ${updated} atualizado${updated !== 1 ? 's' : ''}`, 'success')
    setResult(null)
    setFile(null)
    setJsonText('')
  }, [addToast])

  // File drag-and-drop
  const handleDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    const dropped = e.dataTransfer.files[0]
    if (dropped) setFile(dropped)
  }

  const handleFileImport = async () => {
    if (!file) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const data = await apiPostForm('/api/sysreptor/import/file', fd)
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const loadProjects = async () => {
    setLoadingProjects(true)
    try {
      const data = await apiGet('/api/sysreptor/projects')
      setProjects(data)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setLoadingProjects(false)
    }
  }

  const handlePull = async () => {
    if (!selectedProject) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const data = await apiPost('/api/sysreptor/import/pull', { project_id: selectedProject })
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleJsonProcess = async () => {
    if (!jsonText.trim()) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      let parsed
      try { parsed = JSON.parse(jsonText) } catch { throw new Error('JSON inválido') }
      const findings = Array.isArray(parsed) ? parsed : (parsed.findings || [])
      const data = await apiPost('/api/sysreptor/import/json', { findings })
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const methods = [
    { id: 'file',   label: 'Upload de arquivo' },
    { id: 'pull',   label: 'Pull remoto' },
    { id: 'json',   label: 'Colar JSON' },
  ]

  return (
    <div className="space-y-5 fade-in">
      {/* Method Selector */}
      <div className="flex gap-1 p-1 bg-cyber-bg border border-cyber-border rounded-lg w-fit">
        {methods.map(m => (
          <button
            key={m.id}
            onClick={() => { setMethod(m.id); setResult(null); setError(null) }}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${method === m.id ? 'bg-cyber-accent text-cyber-bg' : 'text-slate-400 hover:text-slate-200'}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* File Upload */}
      {method === 'file' && (
        <div className="space-y-4">
          <div
            className={`relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all
              ${dragging ? 'border-cyber-accent bg-cyber-accent/10' : 'border-cyber-border hover:border-cyber-accent/40 bg-cyber-panel/30'}
            `}
            onDragEnter={e => { e.preventDefault(); setDragging(true) }}
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
          >
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept=".zip,.json"
              onChange={e => setFile(e.target.files[0])}
            />
            {file ? (
              <div className="space-y-1">
                <FileText size={28} className="mx-auto text-cyber-accent" />
                <p className="text-sm font-medium text-slate-200">{file.name}</p>
                <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
                <button
                  onClick={e => { e.stopPropagation(); setFile(null) }}
                  className="text-xs text-red-400 hover:underline mt-1"
                >
                  Remover
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <Upload size={28} className="mx-auto text-slate-500" />
                <p className="text-sm text-slate-400">Arraste um arquivo <span className="text-cyber-accent font-mono">.zip</span> ou <span className="text-cyber-accent font-mono">.json</span> exportado do SysReptor</p>
                <p className="text-xs text-slate-600">ou clique para navegar</p>
              </div>
            )}
          </div>
          {file && (
            <button className="btn-primary w-full" onClick={handleFileImport} disabled={loading}>
              {loading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              {loading ? 'Importando...' : 'Importar'}
            </button>
          )}
        </div>
      )}

      {/* Pull Remoto */}
      {method === 'pull' && (
        <div className="space-y-4">
          {!connected ? (
            <div className="flex items-center gap-2 text-sm text-yellow-300 bg-yellow-900/20 border border-yellow-700/30 rounded-lg px-4 py-3">
              <AlertTriangle size={15} />
              Configure o SysReptor na seção abaixo para usar o pull remoto.
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button className="btn-outline text-sm" onClick={loadProjects} disabled={loadingProjects}>
                  {loadingProjects ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  Carregar projetos
                </button>
                {projects.length > 0 && <span className="text-xs text-slate-500">{projects.length} projetos</span>}
              </div>
              {loadingProjects && <Skeleton lines={3} />}
              {projects.length > 0 && (
                <div className="space-y-2">
                  <label className="label">Projeto</label>
                  <select
                    className="input"
                    value={selectedProject}
                    onChange={e => setSelectedProject(e.target.value)}
                  >
                    <option value="">Selecione um projeto...</option>
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <button
                    className="btn-primary w-full text-sm"
                    onClick={handlePull}
                    disabled={!selectedProject || loading}
                  >
                    {loading ? <Loader2 size={14} className="animate-spin" /> : <GitPullRequest size={14} />}
                    {loading ? 'Importando...' : 'Importar findings'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* JSON Paste */}
      {method === 'json' && (
        <div className="space-y-3">
          <label className="label">Cole o JSON exportado do SysReptor</label>
          <textarea
            className="input h-48 resize-y font-mono text-xs"
            placeholder='[{"id": "...", "title": "...", "severity": "high", ...}]'
            value={jsonText}
            onChange={e => setJsonText(e.target.value)}
          />
          <button
            className="btn-primary w-full text-sm"
            onClick={handleJsonProcess}
            disabled={!jsonText.trim() || loading}
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <FileJson size={14} />}
            {loading ? 'Processando...' : 'Processar'}
          </button>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 text-sm text-red-300 bg-red-900/20 border border-red-700/30 rounded-lg px-4 py-3 fade-in">
          <XCircle size={15} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {result && !loading && (
        <div className="card p-4 space-y-3 fade-in">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
            <CheckCircle2 size={15} className="text-green-400" />
            Resultado da importação
          </h3>
          <ImportResults result={result} onMerge={handleMerge} />
        </div>
      )}
    </div>
  )
}

// ── Tab: Export ────────────────────────────────────────────────────────────────

function ExportTab({ addToast, connected }) {
  const allFindings = readFindings()
  const sorted = [...allFindings].sort((a, b) => {
    const sa = SEVERITY[a.severity]?.score ?? 0
    const sb = SEVERITY[b.severity]?.score ?? 0
    return sb - sa
  })

  const [checked, setChecked] = useState(() => new Set(allFindings.map(f => f.id)))
  const [projectName, setProjectName] = useState(`PentestArsenal Export ${todayStr()}`)
  const [loadingJson, setLoadingJson] = useState(false)
  const [loadingZip, setLoadingZip] = useState(false)
  const [loadingPush, setLoadingPush] = useState(false)

  const [projects, setProjects] = useState([])
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [pushProject, setPushProject] = useState('')
  const [showPushPanel, setShowPushPanel] = useState(false)

  const toggle = (id) => setChecked(prev => {
    const next = new Set(prev)
    next.has(id) ? next.delete(id) : next.add(id)
    return next
  })
  const toggleAll = () => setChecked(prev => prev.size === allFindings.length ? new Set() : new Set(allFindings.map(f => f.id)))

  const selectedFindings = sorted.filter(f => checked.has(f.id))

  const handleDownloadJson = async () => {
    if (!selectedFindings.length) return
    setLoadingJson(true)
    try {
      const data = await apiPost('/api/sysreptor/export/json', { findings: selectedFindings, project_name: projectName })
      downloadJson(data, `${projectName.replace(/\s+/g, '_')}.json`)
      addToast(`${data.count || selectedFindings.length} findings exportados como JSON`, 'success')
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setLoadingJson(false)
    }
  }

  const handleDownloadZip = async () => {
    if (!selectedFindings.length) return
    setLoadingZip(true)
    try {
      const blob = await apiPostBlob('/api/sysreptor/export/zip', { findings: selectedFindings, project_name: projectName })
      downloadBlob(blob, `${projectName.replace(/\s+/g, '_')}.zip`)
      addToast('ZIP exportado com sucesso', 'success')
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setLoadingZip(false)
    }
  }

  const loadProjects = async () => {
    setLoadingProjects(true)
    try {
      const data = await apiGet('/api/sysreptor/projects')
      setProjects(data)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setLoadingProjects(false)
    }
  }

  const handlePush = async () => {
    if (!selectedFindings.length) return
    setLoadingPush(true)
    try {
      const data = await apiPost('/api/sysreptor/export/push', {
        project_id: pushProject || undefined,
        findings: selectedFindings,
        project_name: projectName,
      })
      addToast(`${data.pushed_count} finding${data.pushed_count !== 1 ? 's' : ''} enviados ao SysReptor`, 'success')
      setShowPushPanel(false)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setLoadingPush(false)
    }
  }

  const grouped = SEVERITY_ORDER.reduce((acc, sev) => {
    const list = sorted.filter(f => f.severity === sev)
    if (list.length) acc.push({ sev, list })
    return acc
  }, [])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 fade-in">
      {/* Left: Finding Selector */}
      <div className="card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-300">Findings</h3>
          <span className="text-xs text-slate-500">{checked.size} selecionados</span>
        </div>
        <div className="flex items-center gap-2 border-b border-cyber-border pb-2">
          <input
            type="checkbox"
            checked={checked.size === allFindings.length && allFindings.length > 0}
            onChange={toggleAll}
            className="accent-cyber-accent"
          />
          <span className="text-xs text-slate-400">Selecionar todos ({allFindings.length})</span>
        </div>
        {!allFindings.length ? (
          <div className="text-sm text-slate-500 italic text-center py-6">Nenhum finding cadastrado.</div>
        ) : (
          <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
            {grouped.map(({ sev, list }) => (
              <div key={sev}>
                <div className="text-xs uppercase tracking-wider text-slate-500 mb-1.5">{sev}</div>
                <div className="space-y-1">
                  {list.map(f => (
                    <label key={f.id} className="flex items-center gap-2.5 py-1.5 px-2 rounded hover:bg-cyber-panel cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={checked.has(f.id)}
                        onChange={() => toggle(f.id)}
                        className="accent-cyber-accent"
                      />
                      <SeverityBadge severity={f.severity} />
                      <span className="text-sm text-slate-200 truncate flex-1">{f.title}</span>
                      <StatusBadge status={f.status} />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right: Export Options */}
      <div className="space-y-4">
        <div className="card p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-300">Opções de exportação</h3>
          <div className="space-y-1">
            <label className="label">Nome do projeto</label>
            <input
              className="input"
              value={projectName}
              onChange={e => setProjectName(e.target.value)}
            />
          </div>
          <div className="text-xs text-slate-500">{checked.size} finding{checked.size !== 1 ? 's' : ''} selecionado{checked.size !== 1 ? 's' : ''}</div>
          <div className="grid grid-cols-1 gap-2">
            <button
              className="btn-outline text-sm w-full"
              onClick={handleDownloadJson}
              disabled={!checked.size || loadingJson}
            >
              {loadingJson ? <Loader2 size={14} className="animate-spin" /> : <FileJson size={14} />}
              {loadingJson ? 'Exportando...' : 'Download JSON'}
            </button>
            <button
              className="btn-outline text-sm w-full"
              onClick={handleDownloadZip}
              disabled={!checked.size || loadingZip}
            >
              {loadingZip ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />}
              {loadingZip ? 'Gerando ZIP...' : 'Download ZIP'}
            </button>
          </div>
        </div>

        {/* Push to SysReptor */}
        {connected && (
          <div className="card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <Send size={14} className="text-cyber-accent" />
                Push para SysReptor
              </h3>
              <button
                className="btn-ghost text-xs"
                onClick={() => { setShowPushPanel(v => !v); if (!showPushPanel) loadProjects() }}
              >
                {showPushPanel ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
            </div>
            {showPushPanel && (
              <div className="space-y-3 fade-in">
                {loadingProjects ? (
                  <Skeleton lines={2} />
                ) : (
                  <>
                    <div className="space-y-1">
                      <label className="label">Projeto destino</label>
                      <select className="input" value={pushProject} onChange={e => setPushProject(e.target.value)}>
                        <option value="">Criar novo projeto</option>
                        {projects.map(p => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      className="btn-primary w-full text-sm"
                      onClick={handlePush}
                      disabled={!checked.size || loadingPush}
                    >
                      {loadingPush ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      {loadingPush ? 'Enviando...' : `Enviar ${checked.size} finding${checked.size !== 1 ? 's' : ''}`}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {!connected && (
          <div className="flex items-center gap-2 text-sm text-slate-500 bg-cyber-panel border border-cyber-border rounded-lg px-4 py-3">
            <WifiOff size={14} />
            Configure o SysReptor para habilitar o push remoto.
          </div>
        )}
      </div>
    </div>
  )
}

// ── Tab: Sync ──────────────────────────────────────────────────────────────────

function SyncTab({ addToast, connected }) {
  const [projects, setProjects] = useState([])
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [selectedProject, setSelectedProject] = useState('')
  const [mode, setMode] = useState('pull')
  const [loading, setLoading] = useState(false)
  const [syncResult, setSyncResult] = useState(null)
  const [error, setError] = useState(null)
  const [conflictResolutions, setConflictResolutions] = useState({})
  const [applying, setApplying] = useState(false)

  const loadProjects = async () => {
    setLoadingProjects(true)
    try {
      const data = await apiGet('/api/sysreptor/projects')
      setProjects(data)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setLoadingProjects(false)
    }
  }

  const handleSync = async () => {
    if (!selectedProject) return
    setLoading(true)
    setError(null)
    setSyncResult(null)
    setConflictResolutions({})
    try {
      const localFindings = readFindings()
      const data = await apiPost('/api/sysreptor/sync', {
        project_id: selectedProject,
        local_findings: localFindings,
        mode,
      })
      setSyncResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const resolveConflict = (id, choice) => {
    setConflictResolutions(prev => ({ ...prev, [id]: choice }))
  }

  const allConflictsResolved = syncResult?.conflicts?.length > 0
    ? syncResult.conflicts.every(c => conflictResolutions[c.id || c.local?.id])
    : true

  const handleApply = async () => {
    if (!syncResult) return
    setApplying(true)
    try {
      const existing = readFindings()
      let updated = [...existing]

      const toAdd = syncResult.to_add || []
      const toUpdate = syncResult.to_update || []
      const resolvedConflicts = (syncResult.conflicts || []).map(c => {
        const id = c.id || c.local?.id
        const choice = conflictResolutions[id]
        return choice === 'remote' ? c.remote : c.local
      }).filter(Boolean)

      for (const f of toAdd) {
        updated.push({ ...f, id: f.id || uid('f'), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
      }
      for (const f of [...toUpdate, ...resolvedConflicts]) {
        const idx = updated.findIndex(e => e.id === f.id || (e.sysreptor_id && e.sysreptor_id === f.sysreptor_id))
        if (idx >= 0) {
          updated[idx] = { ...updated[idx], ...f, updatedAt: new Date().toISOString() }
        } else {
          updated.push({ ...f, id: f.id || uid('f'), updatedAt: new Date().toISOString() })
        }
      }

      writeFindings(updated)
      addToast(`Sincronização aplicada: +${toAdd.length} adicionados, ~${toUpdate.length + resolvedConflicts.length} atualizados`, 'success')
      setSyncResult(null)
      setConflictResolutions({})
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setApplying(false)
    }
  }

  if (!connected) {
    return (
      <div className="fade-in flex flex-col items-center justify-center gap-3 py-16 text-center">
        <WifiOff size={32} className="text-slate-600" />
        <p className="text-slate-400 text-sm">Configure o SysReptor na seção de configuração abaixo para usar a sincronização.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5 fade-in">
      {/* Controls */}
      <div className="card p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 mb-1">
              <label className="label mb-0">Projeto remoto</label>
              <button className="btn-ghost text-xs py-0.5 px-1.5" onClick={loadProjects} disabled={loadingProjects}>
                {loadingProjects ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
              </button>
            </div>
            {loadingProjects ? <Skeleton lines={1} /> : (
              <select className="input" value={selectedProject} onChange={e => setSelectedProject(e.target.value)}>
                <option value="">Selecione um projeto...</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
          </div>
          <div className="space-y-1">
            <label className="label">Modo de sincronização</label>
            <div className="flex flex-col gap-1.5">
              {[
                { id: 'pull',  label: 'Pull (remoto → local)',    icon: GitPullRequest },
                { id: 'push',  label: 'Push (local → remoto)',    icon: Send },
                { id: 'merge', label: 'Merge (bidirecional)',      icon: GitMerge },
              ].map(m => (
                <label key={m.id} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="sync-mode"
                    value={m.id}
                    checked={mode === m.id}
                    onChange={() => setMode(m.id)}
                    className="accent-cyber-accent"
                  />
                  <m.icon size={13} className="text-slate-400" />
                  <span className="text-sm text-slate-300">{m.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <button
          className="btn-primary text-sm"
          onClick={handleSync}
          disabled={!selectedProject || loading}
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <ArrowUpDown size={14} />}
          {loading ? 'Sincronizando...' : 'Iniciar sincronização'}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 text-sm text-red-300 bg-red-900/20 border border-red-700/30 rounded-lg px-4 py-3 fade-in">
          <XCircle size={15} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {syncResult && !loading && (
        <div className="space-y-4 fade-in">
          {/* Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'A adicionar', value: syncResult.to_add?.length ?? 0,        color: 'text-green-400',  bg: 'bg-green-900/20 border-green-700/30' },
              { label: 'A atualizar', value: syncResult.to_update?.length ?? 0,      color: 'text-blue-400',   bg: 'bg-blue-900/20 border-blue-700/30' },
              { label: 'Conflitos',   value: syncResult.conflicts?.length ?? 0,      color: 'text-yellow-400', bg: 'bg-yellow-900/20 border-yellow-700/30' },
              { label: 'Sem alteração', value: syncResult.unchanged_count ?? 0,      color: 'text-slate-400',  bg: 'bg-cyber-panel border-cyber-border' },
            ].map(c => (
              <div key={c.label} className={`rounded-lg px-4 py-3 border ${c.bg}`}>
                <div className={`text-xl font-semibold ${c.color}`}>{c.value}</div>
                <div className="text-xs text-slate-400 mt-0.5">{c.label}</div>
              </div>
            ))}
          </div>

          {/* Conflicts */}
          {(syncResult.conflicts || []).length > 0 && (
            <div className="card p-4 space-y-3">
              <h3 className="text-sm font-semibold text-yellow-300 flex items-center gap-2">
                <AlertTriangle size={15} />
                Conflitos ({syncResult.conflicts.length})
              </h3>
              <p className="text-xs text-slate-500">Escolha qual versão manter para cada conflito.</p>
              <div className="space-y-4">
                {syncResult.conflicts.map((c, i) => {
                  const id = c.id || c.local?.id || i
                  const resolution = conflictResolutions[id]
                  return (
                    <div key={id} className={`rounded-lg border overflow-hidden ${resolution ? 'border-green-700/40' : 'border-yellow-700/30'}`}>
                      <div className="bg-cyber-panel px-3 py-2 flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-300">{c.local?.title || c.remote?.title || `Conflito #${i+1}`}</span>
                        {resolution && (
                          <span className="text-xs text-green-400 flex items-center gap-1">
                            <Check size={12} />
                            {resolution === 'local' ? 'Local mantido' : 'Remoto aplicado'}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 divide-x divide-cyber-border">
                        {/* Local */}
                        <div className={`p-3 space-y-2 ${resolution === 'local' ? 'bg-green-900/10' : ''}`}>
                          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Local</div>
                          <div className="text-xs text-slate-300 space-y-1">
                            {c.local?.title && <div><span className="text-slate-500">Título:</span> {c.local.title}</div>}
                            {c.local?.severity && <div className="flex gap-1 items-center"><span className="text-slate-500">Severidade:</span> <SeverityBadge severity={c.local.severity} /></div>}
                            {c.local?.description && <div className="text-slate-400 line-clamp-2">{c.local.description.slice(0, 120)}{c.local.description.length > 120 ? '…' : ''}</div>}
                          </div>
                          <button
                            className={`btn-ghost text-xs border border-cyber-border ${resolution === 'local' ? 'bg-green-900/20 border-green-700/40 text-green-300' : ''}`}
                            onClick={() => resolveConflict(id, 'local')}
                          >
                            {resolution === 'local' ? <Check size={12} /> : null}
                            Manter local
                          </button>
                        </div>
                        {/* Remote */}
                        <div className={`p-3 space-y-2 ${resolution === 'remote' ? 'bg-blue-900/10' : ''}`}>
                          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Remoto</div>
                          <div className="text-xs text-slate-300 space-y-1">
                            {c.remote?.title && <div><span className="text-slate-500">Título:</span> {c.remote.title}</div>}
                            {c.remote?.severity && <div className="flex gap-1 items-center"><span className="text-slate-500">Severidade:</span> <SeverityBadge severity={c.remote.severity} /></div>}
                            {c.remote?.description && <div className="text-slate-400 line-clamp-2">{c.remote.description.slice(0, 120)}{c.remote.description.length > 120 ? '…' : ''}</div>}
                          </div>
                          <button
                            className={`btn-ghost text-xs border border-cyber-border ${resolution === 'remote' ? 'bg-blue-900/20 border-blue-700/40 text-blue-300' : ''}`}
                            onClick={() => resolveConflict(id, 'remote')}
                          >
                            {resolution === 'remote' ? <Check size={12} /> : null}
                            Usar remoto
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Preview lists for non-conflict items */}
          {((syncResult.to_add || []).length > 0 || (syncResult.to_update || []).length > 0) && (
            <div className="card p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-300">Preview das alterações</h3>
              {(syncResult.to_add || []).length > 0 && (
                <div>
                  <div className="text-xs text-green-400 mb-1.5 font-medium">+ {syncResult.to_add.length} a adicionar</div>
                  <div className="space-y-1">
                    {syncResult.to_add.slice(0, 5).map((f, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-slate-300 py-1">
                        <SeverityBadge severity={f.severity} />
                        <span className="truncate">{f.title}</span>
                      </div>
                    ))}
                    {syncResult.to_add.length > 5 && <div className="text-xs text-slate-600">... e mais {syncResult.to_add.length - 5}</div>}
                  </div>
                </div>
              )}
              {(syncResult.to_update || []).length > 0 && (
                <div>
                  <div className="text-xs text-blue-400 mb-1.5 font-medium">~ {syncResult.to_update.length} a atualizar</div>
                  <div className="space-y-1">
                    {syncResult.to_update.slice(0, 5).map((f, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-slate-300 py-1">
                        <SeverityBadge severity={f.severity} />
                        <span className="truncate">{f.title}</span>
                      </div>
                    ))}
                    {syncResult.to_update.length > 5 && <div className="text-xs text-slate-600">... e mais {syncResult.to_update.length - 5}</div>}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Apply button */}
          <button
            className="btn-primary w-full text-sm"
            onClick={handleApply}
            disabled={applying || !allConflictsResolved}
          >
            {applying ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {applying ? 'Aplicando...' : (allConflictsResolved ? 'Aplicar sincronização' : `Resolva os ${(syncResult.conflicts || []).filter(c => !conflictResolutions[c.id || c.local?.id]).length} conflito(s) restante(s)`)}
          </button>
        </div>
      )}
    </div>
  )
}

// ── Tab: Templates ─────────────────────────────────────────────────────────────

function TemplatesTab({ addToast, connected }) {
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [modalTemplate, setModalTemplate] = useState(null)
  const [modalTitle, setModalTitle] = useState('')

  const loadTemplates = async () => {
    setLoading(true)
    try {
      const data = await apiGet('/api/sysreptor/templates')
      setTemplates(data)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleUseTemplate = (tpl) => {
    setModalTemplate(tpl)
    setModalTitle(tpl.name || tpl.title || '')
  }

  const confirmUseTemplate = () => {
    if (!modalTemplate) return
    const existing = readFindings()
    const newFinding = {
      id: uid('f'),
      title: modalTitle || modalTemplate.name || 'Novo finding',
      severity: modalTemplate.severity || 'medium',
      status: 'open',
      description: modalTemplate.description || '',
      impact: modalTemplate.impact || '',
      remediation: modalTemplate.remediation || '',
      references: modalTemplate.references || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    writeFindings([...existing, newFinding])
    addToast(`Finding "${newFinding.title}" criado a partir do template`, 'success')
    setModalTemplate(null)
    setModalTitle('')
  }

  const filtered = templates.filter(t =>
    (t.name || t.title || '').toLowerCase().includes(search.toLowerCase()) ||
    (t.tags || []).some(tag => tag.toLowerCase().includes(search.toLowerCase()))
  )

  if (!connected) {
    return (
      <div className="fade-in flex flex-col items-center justify-center gap-3 py-16 text-center">
        <WifiOff size={32} className="text-slate-600" />
        <p className="text-slate-400 text-sm">Configure o SysReptor para carregar templates.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4 fade-in">
      <div className="flex items-center gap-3">
        <button className="btn-outline text-sm" onClick={loadTemplates} disabled={loading}>
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          {loading ? 'Carregando...' : 'Carregar templates'}
        </button>
        {templates.length > 0 && (
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              className="input pl-8"
              placeholder="Buscar templates..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        )}
      </div>

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card p-4 space-y-2 animate-pulse">
              <div className="h-4 bg-cyber-border/60 rounded w-3/4" />
              <div className="h-3 bg-cyber-border/40 rounded w-1/2" />
              <div className="h-3 bg-cyber-border/30 rounded w-2/3" />
            </div>
          ))}
        </div>
      )}

      {!loading && templates.length === 0 && (
        <div className="text-sm text-slate-500 italic text-center py-8">
          Clique em "Carregar templates" para buscar templates do SysReptor.
        </div>
      )}

      {!loading && filtered.length === 0 && templates.length > 0 && (
        <div className="text-sm text-slate-500 italic text-center py-8">Nenhum template encontrado para "{search}".</div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map(tpl => (
            <div key={tpl.id} className="card p-4 space-y-2 hover:border-cyber-accent/30 transition-colors group">
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-200 line-clamp-2">{tpl.name || tpl.title}</h4>
                {tpl.severity && <SeverityBadge severity={tpl.severity} />}
              </div>
              {tpl.language && (
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <FileText size={12} />
                  {tpl.language}
                </div>
              )}
              {tpl.tags && tpl.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {tpl.tags.slice(0, 4).map(tag => (
                    <span key={tag} className="chip text-xs py-0.5">{tag}</span>
                  ))}
                  {tpl.tags.length > 4 && <span className="text-xs text-slate-600">+{tpl.tags.length - 4}</span>}
                </div>
              )}
              <button
                className="btn-ghost text-xs w-full border border-cyber-border group-hover:border-cyber-accent/30 group-hover:text-cyber-accent mt-1"
                onClick={() => handleUseTemplate(tpl)}
              >
                <Plus size={12} />
                Usar como base
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="card p-5 w-full max-w-md space-y-4 fade-in">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-200">Criar finding a partir do template</h3>
              <button className="btn-ghost p-1" onClick={() => setModalTemplate(null)}><X size={16} /></button>
            </div>
            <div className="text-xs text-slate-500">
              Template: <span className="text-slate-300">{modalTemplate.name || modalTemplate.title}</span>
            </div>
            <div className="space-y-1">
              <label className="label">Título do finding</label>
              <input
                className="input"
                value={modalTitle}
                onChange={e => setModalTitle(e.target.value)}
                placeholder="Nome do finding..."
                autoFocus
                onKeyDown={e => e.key === 'Enter' && confirmUseTemplate()}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-ghost text-sm" onClick={() => setModalTemplate(null)}>Cancelar</button>
              <button className="btn-primary text-sm" onClick={confirmUseTemplate} disabled={!modalTitle.trim()}>
                <Plus size={13} />
                Criar finding
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Config Section ─────────────────────────────────────────────────────────────

function ConfigSection({ onStatusChange }) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [apiToken, setApiToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testResult, setTestResult] = useState(null)

  useEffect(() => {
    apiGet('/api/sysreptor/config').then(data => {
      setUrl(data.url || '')
    }).catch(() => {})
  }, [])

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const data = await apiGet('/api/sysreptor/status')
      setTestResult({ ok: data.connected, version: data.version, url: data.url })
      onStatusChange(data)
    } catch (err) {
      setTestResult({ ok: false, error: err.message })
      onStatusChange({ connected: false })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await apiPut('/api/sysreptor/config', { url, api_token: apiToken || undefined })
      setTestResult(null)
    } catch (err) {
      setTestResult({ ok: false, error: err.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="border border-cyber-border rounded-xl overflow-hidden mt-6">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 bg-cyber-card hover:bg-cyber-panel transition-colors text-left"
      >
        <div className="p-1.5 rounded-md bg-cyber-accent/10 border border-cyber-accent/20">
          <Settings size={14} className="text-cyber-accent" />
        </div>
        <span className="text-sm font-medium text-slate-300">Configuração do SysReptor</span>
        {open ? <ChevronDown size={15} className="ml-auto text-slate-500" /> : <ChevronRight size={15} className="ml-auto text-slate-500" />}
      </button>
      {open && (
        <div className="p-4 bg-cyber-panel space-y-4 fade-in">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="label">SysReptor URL</label>
              <input
                className="input"
                placeholder="https://sysreptor.example.com"
                value={url}
                onChange={e => setUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="label">API Token</label>
              <div className="relative">
                <input
                  className="input pr-9"
                  type={showToken ? 'text' : 'password'}
                  placeholder={showToken ? 'seu-token-aqui' : '••••••••••••••••'}
                  value={apiToken}
                  onChange={e => setApiToken(e.target.value)}
                />
                <button
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  onClick={() => setShowToken(v => !v)}
                  type="button"
                >
                  {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button className="btn-outline text-sm" onClick={handleTest} disabled={testing}>
              {testing ? <Loader2 size={13} className="animate-spin" /> : <Wifi size={13} />}
              {testing ? 'Testando...' : 'Testar conexão'}
            </button>
            <button className="btn-primary text-sm" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
          {testResult && (
            <div className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg border fade-in
              ${testResult.ok
                ? 'bg-green-900/20 border-green-700/30 text-green-300'
                : 'bg-red-900/20 border-red-700/30 text-red-300'
              }`}
            >
              {testResult.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              {testResult.ok
                ? `Conectado${testResult.version ? ` — v${testResult.version}` : ''}${testResult.url ? ` (${testResult.url})` : ''}`
                : (testResult.error || 'Falha na conexão')}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Status Bar ─────────────────────────────────────────────────────────────────

function StatusBar({ status, onRefresh, refreshing }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-cyber-panel border border-cyber-border rounded-lg mb-4">
      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${status?.connected ? 'bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.7)]' : 'bg-slate-600'}`} />
      <div className="flex-1 min-w-0">
        <span className="text-sm text-slate-300">
          {status?.connected
            ? <>Conectado ao SysReptor{status.url ? <> — <span className="text-slate-500 text-xs font-mono">{status.url}</span></> : ''}{status.version ? <span className="text-xs text-slate-600 ml-1">v{status.version}</span> : ''}</>
            : <span className="text-slate-500">SysReptor não configurado ou desconectado</span>
          }
        </span>
      </div>
      <button
        className="btn-ghost py-1 px-2 text-xs"
        onClick={onRefresh}
        disabled={refreshing}
        title="Verificar status"
      >
        <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
      </button>
    </div>
  )
}

// ── Main Component ─────────────────────────────────────────────────────────────

export default function SysReptor() {
  const [activeTab, setActiveTab] = useState('import')
  const [status, setStatus] = useState(null)
  const [refreshingStatus, setRefreshingStatus] = useState(false)
  const { toasts, addToast, removeToast } = useToast()

  const connected = status?.connected === true

  const refreshStatus = useCallback(async () => {
    setRefreshingStatus(true)
    try {
      const data = await apiGet('/api/sysreptor/status')
      setStatus(data)
    } catch {
      setStatus({ connected: false })
    } finally {
      setRefreshingStatus(false)
    }
  }, [])

  useEffect(() => {
    refreshStatus()
  }, [refreshStatus])

  return (
    <div className="fade-in">
      <PageHeader
        icon={RefreshCw}
        title="SysReptor"
        subtitle="Importação, exportação e sincronização bidirecional"
      />

      <StatusBar status={status} onRefresh={refreshStatus} refreshing={refreshingStatus} />

      {/* Tabs */}
      <div className="flex gap-0.5 border-b border-cyber-border mb-5">
        {TABS.map(tab => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px
                ${activeTab === tab.id
                  ? 'border-cyber-accent text-cyber-accent'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-cyber-border'
                }
              `}
            >
              <Icon size={15} />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'import' && (
          <ImportTab addToast={addToast} connected={connected} />
        )}
        {activeTab === 'export' && (
          <ExportTab addToast={addToast} connected={connected} />
        )}
        {activeTab === 'sync' && (
          <SyncTab addToast={addToast} connected={connected} />
        )}
        {activeTab === 'templates' && (
          <TemplatesTab addToast={addToast} connected={connected} />
        )}
      </div>

      {/* Config Section */}
      <ConfigSection onStatusChange={(s) => setStatus(s)} />

      {/* Toast Container */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  )
}
