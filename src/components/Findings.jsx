import { useMemo, useState, useRef, useCallback, useEffect } from 'react'
import {
  Bug, Plus, Trash2, Edit3, X, Search, ExternalLink, Upload, Image,
  Lock, Tag, AlertCircle, ChevronDown, ChevronUp, ZoomIn, RefreshCw,
  Globe, Zap, Smartphone, Cloud, Server, Target, ClipboardList, MapPin,
  AlertTriangle, CheckCheck, ScanText, Copy, Check, FileInput, CheckSquare, Square,
  Sparkles, Loader2, Send, RotateCcw
} from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { uid, formatDate, SEVERITY, STATUS } from '../lib/utils.js'
import NistCard from './NistCard.jsx'
import { detectAndParse } from '../lib/parseImport.js'
import { api } from '../lib/api.js'

// ── Constants ─────────────────────────────────────────────────────────────────

const SCOPES = [
  { id: 'web',      label: 'Web Application',      icon: Globe },
  { id: 'api',      label: 'API / REST / GraphQL',  icon: Zap },
  { id: 'mobile',   label: 'Mobile (iOS/Android)',  icon: Smartphone },
  { id: 'cloud',    label: 'Cloud / AWS / GCP',     icon: Cloud },
  { id: 'infra',    label: 'Infra / Rede',          icon: Server },
  { id: 'red-team', label: 'Red Team / Physical',   icon: Target },
  { id: 'audit',    label: 'Auditoria / Compliance', icon: ClipboardList },
  { id: 'other',    label: 'Outro',                  icon: MapPin },
]

const VULN_TYPES = [
  // Web
  'XSS (Reflected)', 'XSS (Stored)', 'XSS (DOM)', 'SQL Injection', 'NoSQL Injection',
  'Command Injection', 'SSRF', 'XXE', 'IDOR / BOLA', 'Broken Access Control',
  'Authentication Bypass', 'Privilege Escalation', 'CSRF', 'Open Redirect',
  'Path Traversal / LFI', 'RFI', 'File Upload', 'RCE', 'Deserialization',
  'Race Condition', 'Business Logic', 'Information Disclosure',
  'Sensitive Data Exposure', 'Misconfiguration', 'CRLF Injection',
  'SSTI', 'Subdomain Takeover', 'JWT Issue', 'OAuth Issue', 'CORS Misconfig',
  'Rate Limiting', 'GraphQL Issue', 'Cache Poisoning', 'Prototype Pollution',
  // API
  'Mass Assignment', 'BFLA / Function Level Auth', 'API Key Exposure',
  'Insecure Direct Object Reference (API)', 'Improper Assets Management',
  // Mobile
  'Insecure Storage', 'Insecure Communication', 'WebView Vulnerability',
  'Deep Link Hijacking', 'Sensitive Data in Logs', 'Improper Platform Usage',
  // Cloud
  'S3 Bucket Misconfiguration', 'IAM Privilege Escalation', 'Metadata Service (IMDS)',
  'Container Escape', 'Exposed Cloud Credentials', 'Unrestricted Outbound Access',
  // Infrastructure
  'SMB / RPC Vulnerability', 'RDP Vulnerability', 'SSH Weak Config',
  'Network Misconfiguration', 'CVE Exploitation', 'Unpatched Service',
  'Default Credentials', 'Weak Encryption', 'Certificate Issue',
  // Red Team
  'Phishing', 'Physical Access', 'Social Engineering', 'Credential Stuffing',
  // General
  'Custom',
]

const ENVIRONMENTS = [
  { value: 'prod',    label: 'Produção' },
  { value: 'staging', label: 'Staging' },
  { value: 'homolog', label: 'Homologação' },
  { value: 'dev',     label: 'Desenvolvimento' },
  { value: 'internal',label: 'Interno' },
]

const OWASP_TOP10 = [
  { id: 'A01:2021', label: 'A01 — Broken Access Control' },
  { id: 'A02:2021', label: 'A02 — Cryptographic Failures' },
  { id: 'A03:2021', label: 'A03 — Injection' },
  { id: 'A04:2021', label: 'A04 — Insecure Design' },
  { id: 'A05:2021', label: 'A05 — Security Misconfiguration' },
  { id: 'A06:2021', label: 'A06 — Vulnerable & Outdated Components' },
  { id: 'A07:2021', label: 'A07 — Identification & Authentication Failures' },
  { id: 'A08:2021', label: 'A08 — Software & Data Integrity Failures' },
  { id: 'A09:2021', label: 'A09 — Security Logging & Monitoring Failures' },
  { id: 'A10:2021', label: 'A10 — SSRF' },
]

// CWE common options for datalist
const COMMON_CWES = [
  'CWE-79', 'CWE-89', 'CWE-22', 'CWE-78', 'CWE-200', 'CWE-352',
  'CWE-918', 'CWE-611', 'CWE-639', 'CWE-434', 'CWE-307', 'CWE-287',
  'CWE-798', 'CWE-502', 'CWE-601', 'CWE-94', 'CWE-362', 'CWE-330',
  'CWE-284', 'CWE-285', 'CWE-400', 'CWE-863',
]

const CWE_HINTS = {
  'CWE-79':  'Cross-site Scripting (XSS)',
  'CWE-89':  'SQL Injection',
  'CWE-22':  'Path Traversal',
  'CWE-78':  'OS Command Injection',
  'CWE-200': 'Exposure of Sensitive Information',
  'CWE-352': 'Cross-Site Request Forgery (CSRF)',
  'CWE-918': 'Server-Side Request Forgery (SSRF)',
  'CWE-611': 'XML External Entity (XXE)',
  'CWE-639': 'IDOR / BOLA',
  'CWE-434': 'Unrestricted File Upload',
  'CWE-307': 'Improper Restriction of Excessive Auth Attempts',
  'CWE-287': 'Improper Authentication',
  'CWE-798': 'Use of Hard-coded Credentials',
  'CWE-502': 'Deserialization of Untrusted Data',
  'CWE-601': 'Open Redirect',
  'CWE-94':  'Code Injection / SSTI',
  'CWE-362': 'Race Condition',
  'CWE-330': 'Use of Insufficiently Random Values',
  'CWE-284': 'Improper Access Control',
  'CWE-285': 'Improper Authorization',
  'CWE-400': 'Uncontrolled Resource Consumption',
  'CWE-863': 'Incorrect Authorization',
}

const MAX_IMAGES    = 10
const MAX_IMG_BYTES = 5 * 1024 * 1024        // 5 MB per image
const WARN_LS_BYTES = 15 * 1024 * 1024       // 15 MB total storage warning
const MAX_CVES      = 10

const emptyForm = {
  id: '',
  title: '',
  targetId: '',
  targetName: '',
  scope: 'web',
  severity: 'medium',
  status: 'open',
  cvss: '',
  cves: [],
  cwes: [],
  vulnType: '',
  vulnTypeCustom: '',
  url: '',
  affectedComponent: '',
  environment: '',
  description: '',
  reproSteps: '',
  impact: '',
  remediation: '',
  references: '',
  pocImages: [],
  notes: '',
  comments: [],
  retests: [],
  dueDate: '',
  likelihood: '',
  compliance: [],
  labels: [],
  createdAt: '',
  updatedAt: '',
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function scopeById(id) {
  return SCOPES.find(s => s.id === id) ?? SCOPES[0]
}

function getSlaStatus(dueDate) {
  if (!dueDate) return 'none'
  const today = new Date(); today.setHours(0,0,0,0)
  const due = new Date(dueDate)
  const diffDays = Math.ceil((due - today) / 86400000)
  if (diffDays < 0) return 'overdue'
  if (diffDays <= 3) return 'due_soon'
  return 'ok'
}

const SLA_META = {
  overdue:  { label: 'Overdue',   cls: 'text-red-400 bg-red-500/10 border-red-500/30' },
  due_soon: { label: 'Due soon',  cls: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30' },
  ok:       { label: 'On track',  cls: 'text-green-400 bg-green-500/10 border-green-500/30' },
  none:     { label: '',          cls: '' },
}

function estimateLocalStorageBytes() {
  let total = 0
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i) || ''
      const val = localStorage.getItem(key) || ''
      total += (key.length + val.length) * 2 // UTF-16
    }
  } catch {}
  return total
}

// ── Tag input for Labels ────────────────────────────────────────────────────

function LabelInput({ value = [], onChange }) {
  const [input, setInput]             = useState('')
  const [error, setError]             = useState('')

  const LABEL_COLORS = [
    'bg-purple-500/20 text-purple-300 border-purple-500/30',
    'bg-pink-500/20 text-pink-300 border-pink-500/30',
    'bg-blue-500/20 text-blue-300 border-blue-500/30',
    'bg-green-500/20 text-green-300 border-green-500/30',
    'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
    'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    'bg-teal-500/20 text-teal-300 border-teal-500/30',
  ]

  function getLabelColor(idx) {
    return LABEL_COLORS[idx % LABEL_COLORS.length]
  }

  function tryAdd(raw) {
    const label = raw.trim()
    if (!label) return
    if (label.length > 20) { setError('Label máx 20 caracteres'); return }
    if (value.includes(label)) { setError('Label já existe'); return }
    if (value.length >= 5) { setError('Máximo 5 labels'); return }
    setError('')
    onChange([...value, label])
    setInput('')
  }

  function handleKey(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      tryAdd(input)
    } else if (e.key === 'Backspace' && !input && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5 items-center bg-cyber-panel border border-cyber-border rounded-md p-2 min-h-[40px] focus-within:ring-2 focus-within:ring-cyber-accent/40 focus-within:border-cyber-accent/40">
        {value.map((label, idx) => (
          <span
            key={label}
            className={`chip text-xs px-2 py-1 border flex items-center gap-1 ${getLabelColor(idx)}`}
          >
            #{label}
            <button
              type="button"
              onClick={() => onChange(value.filter(v => v !== label))}
              className="hover:text-red-400 transition-colors"
            >
              <X size={9} />
            </button>
          </span>
        ))}
        <input
          className="bg-transparent border-none outline-none text-xs text-slate-100 placeholder-slate-600 flex-1 min-w-[120px]"
          placeholder={value.length >= 5 ? 'Máx 5' : 'Label, Enter'}
          value={input}
          onChange={e => { setInput(e.target.value); setError('') }}
          onKeyDown={handleKey}
          onBlur={() => input && tryAdd(input)}
          disabled={value.length >= 5}
        />
      </div>
      {error && <p className="text-xs text-red-400 flex items-center gap-1"><AlertCircle size={10} />{error}</p>}
    </div>
  )
}

// ── Tag input for CVEs ────────────────────────────────────────────────────────

function CVETagInput({ value = [], onChange, maxTags = MAX_CVES }) {
  const [input, setInput]             = useState('')
  const [error, setError]             = useState('')
  const [openNist, setOpenNist]       = useState(null) // cveId currently expanded

  const CVE_RE = /^CVE-\d{4}-\d{4,}$/i

  function tryAdd(raw) {
    const id = raw.trim().toUpperCase()
    if (!id) return
    if (!CVE_RE.test(id)) { setError(`Formato inválido: "${id}". Use CVE-YYYY-NNNNN`); return }
    if (value.includes(id)) { setError('CVE já adicionado'); return }
    if (value.length >= maxTags) { setError(`Máximo de ${maxTags} CVEs`); return }
    setError('')
    onChange([...value, id])
    setInput('')
  }

  function handleKey(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      tryAdd(input)
    } else if (e.key === 'Backspace' && !input && value.length > 0) {
      onChange(value.slice(0, -1))
      setOpenNist(null)
    }
  }

  function remove(id) {
    onChange(value.filter(v => v !== id))
    if (openNist === id) setOpenNist(null)
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5 items-center bg-cyber-panel border border-cyber-border rounded-md p-2 min-h-[40px] focus-within:ring-2 focus-within:ring-cyber-accent/40 focus-within:border-cyber-accent/40">
        {value.map(id => (
          <span key={id} className="chip font-mono text-xs text-cyber-accent border-cyber-accent/20 flex items-center gap-1">
            {id}
            <button
              type="button"
              onClick={() => setOpenNist(openNist === id ? null : id)}
              className="hover:text-cyber-accent2 transition-colors"
              title="Lookup NIST"
            >
              <Search size={9} />
            </button>
            <button
              type="button"
              onClick={() => remove(id)}
              className="hover:text-red-400 transition-colors"
              title="Remover"
            >
              <X size={9} />
            </button>
          </span>
        ))}
        <input
          className="bg-transparent border-none outline-none text-xs text-slate-100 placeholder-slate-600 flex-1 min-w-[140px]"
          placeholder={value.length >= maxTags ? `Máximo ${maxTags}` : 'CVE-YYYY-NNNNN, Enter'}
          value={input}
          onChange={e => { setInput(e.target.value); setError('') }}
          onKeyDown={handleKey}
          onBlur={() => input && tryAdd(input)}
          disabled={value.length >= maxTags}
        />
      </div>
      {error && <p className="text-xs text-red-400 flex items-center gap-1"><AlertCircle size={10} />{error}</p>}
      {openNist && (
        <div className="mt-1">
          <NistCard cveId={openNist} onClose={() => setOpenNist(null)} />
        </div>
      )}
    </div>
  )
}

// ── Tag input for CWEs ────────────────────────────────────────────────────────

function CWETagInput({ value = [], onChange }) {
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const datalistId = 'cwe-datalist-' + Math.random().toString(36).slice(2, 6)

  const CWE_RE = /^CWE-\d+$/i

  function tryAdd(raw) {
    const id = raw.trim().toUpperCase()
    if (!id) return
    if (!CWE_RE.test(id)) { setError(`Formato inválido: "${id}". Use CWE-NNNN`); return }
    if (value.includes(id)) { setError('CWE já adicionado'); return }
    setError('')
    onChange([...value, id])
    setInput('')
  }

  function handleKey(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      tryAdd(input)
    } else if (e.key === 'Backspace' && !input && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div className="space-y-2">
      <datalist id={datalistId}>
        {COMMON_CWES.map(c => <option key={c} value={c} label={CWE_HINTS[c] ?? ''} />)}
      </datalist>
      <div className="flex flex-wrap gap-1.5 items-center bg-cyber-panel border border-cyber-border rounded-md p-2 min-h-[40px] focus-within:ring-2 focus-within:ring-cyber-accent/40 focus-within:border-cyber-accent/40">
        {value.map(id => (
          <span
            key={id}
            className="chip font-mono text-xs text-cyber-accent2 border-cyber-accent2/20 flex items-center gap-1"
            title={CWE_HINTS[id.toUpperCase()] ?? id}
          >
            {id}
            <button
              type="button"
              onClick={() => onChange(value.filter(v => v !== id))}
              className="hover:text-red-400 transition-colors"
            >
              <X size={9} />
            </button>
          </span>
        ))}
        <input
          list={datalistId}
          className="bg-transparent border-none outline-none text-xs text-slate-100 placeholder-slate-600 flex-1 min-w-[120px]"
          placeholder="CWE-NNNN, Enter"
          value={input}
          onChange={e => { setInput(e.target.value); setError('') }}
          onKeyDown={handleKey}
          onBlur={() => input && tryAdd(input)}
        />
      </div>
      {error && <p className="text-xs text-red-400 flex items-center gap-1"><AlertCircle size={10} />{error}</p>}
    </div>
  )
}

// ── POC Image Upload ──────────────────────────────────────────────────────────

function PocImageUpload({ images = [], onChange }) {
  const [dragging, setDragging]       = useState(false)
  const [lightbox, setLightbox]       = useState(null)
  const [error, setError]             = useState('')
  const [storageWarn, setStorageWarn] = useState(false)
  const inputRef = useRef(null)

  function readFile(file) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) { reject(new Error(`Arquivo "${file.name}" não é uma imagem`)); return }
      if (file.size > MAX_IMG_BYTES)       { reject(new Error(`"${file.name}" excede 5 MB`)); return }

      const reader = new FileReader()
      reader.onload  = e => resolve({
        id:       uid('poc'),
        name:     file.name,
        dataUrl:  e.target.result,
        mimeType: file.type,
        size:     file.size,
      })
      reader.onerror = () => reject(new Error(`Falha ao ler "${file.name}"`))
      reader.readAsDataURL(file)
    })
  }

  async function processFiles(files) {
    setError('')
    const available = MAX_IMAGES - images.length
    const toProcess = Array.from(files).slice(0, available)
    if (toProcess.length === 0) { setError(`Máximo de ${MAX_IMAGES} imagens atingido`); return }

    const results = []
    for (const file of toProcess) {
      try {
        const img = await readFile(file)
        results.push(img)
      } catch (err) {
        setError(err.message)
      }
    }

    const next = [...images, ...results]
    onChange(next)

    // Check localStorage usage
    const bytes = estimateLocalStorageBytes()
    setStorageWarn(bytes > WARN_LS_BYTES)
  }

  function handleDrop(e) {
    e.preventDefault()
    setDragging(false)
    processFiles(e.dataTransfer.files)
  }

  function handleRemove(id) {
    onChange(images.filter(img => img.id !== id))
  }

  function fmtSize(bytes) {
    if (bytes < 1024) return `${bytes}B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`
  }

  return (
    <div className="space-y-2">
      {/* Drop zone */}
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={[
          'border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors',
          dragging
            ? 'border-cyber-accent bg-cyber-accent/5'
            : 'border-cyber-border hover:border-cyber-accent/40 hover:bg-cyber-panel/50',
        ].join(' ')}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={e => processFiles(e.target.files)}
        />
        <Upload size={18} className="mx-auto mb-1.5 text-slate-500" />
        <p className="text-xs text-slate-400">
          Arraste imagens ou <span className="text-cyber-accent">clique para selecionar</span>
        </p>
        <p className="text-[10px] text-slate-600 mt-0.5">PNG, JPEG, WEBP · máx 5MB por imagem · {images.length}/{MAX_IMAGES}</p>
      </div>

      {error && (
        <p className="text-xs text-red-400 flex items-center gap-1">
          <AlertCircle size={10} />{error}
        </p>
      )}

      {storageWarn && (
        <p className="text-xs text-yellow-400/80 flex items-center gap-1 bg-yellow-900/10 border border-yellow-700/20 rounded px-2 py-1">
          <AlertTriangle size={10} /> Atenção: uso de localStorage acima de 15MB — imagens antigas podem não salvar.
        </p>
      )}

      {/* Preview grid */}
      {images.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {images.map(img => (
            <div key={img.id} className="relative group rounded-md overflow-hidden border border-cyber-border bg-cyber-bg">
              <img
                src={img.dataUrl}
                alt={img.name}
                className="w-full h-20 object-cover cursor-zoom-in"
                onClick={() => setLightbox(img)}
              />
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1">
                <button
                  onClick={() => setLightbox(img)}
                  className="text-white hover:text-cyber-accent"
                >
                  <ZoomIn size={14} />
                </button>
                <button
                  onClick={() => handleRemove(img.id)}
                  className="text-white hover:text-red-400"
                >
                  <Trash2 size={12} />
                </button>
              </div>
              <div className="px-1 py-0.5 bg-cyber-panel border-t border-cyber-border">
                <p className="text-[10px] text-slate-500 truncate">{img.name}</p>
                <p className="text-[9px] text-slate-600">{fmtSize(img.size)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 btn-ghost p-1 text-slate-300"
          >
            <X size={20} />
          </button>
          <img
            src={lightbox.dataUrl}
            alt={lightbox.name}
            className="max-w-full max-h-full object-contain rounded shadow-2xl"
            onClick={e => e.stopPropagation()}
          />
          <p className="absolute bottom-4 text-xs text-slate-400">{lightbox.name}</p>
        </div>
      )}
    </div>
  )
}

// ── Scope badge ───────────────────────────────────────────────────────────────

function ScopeBadge({ scopeId }) {
  const scope = scopeById(scopeId)
  const Icon  = scope.icon
  return (
    <span className="chip text-xs flex items-center gap-1">
      <Icon size={10} className="text-cyber-accent2" />
      {scope.label}
    </span>
  )
}

// ── Import Modal ──────────────────────────────────────────────────────────────

const SEV_CLS = {
  critical: 'bg-red-500/15 text-red-400 border border-red-500/30',
  high:     'bg-orange-500/15 text-orange-400 border border-orange-500/30',
  medium:   'bg-yellow-500/15 text-yellow-400 border border-yellow-500/30',
  low:      'bg-blue-500/15 text-blue-400 border border-blue-500/30',
  info:     'bg-slate-500/15 text-slate-400 border border-slate-500/30',
}

function ImportModal({ onClose, onImport }) {
  const [step, setStep]         = useState('upload') // upload | preview
  const [source, setSource]     = useState('')
  const [parsed, setParsed]     = useState([])
  const [selected, setSelected] = useState(new Set())
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)
  const fileRef = useRef(null)

  function handleFile(file) {
    if (!file) return
    setLoading(true); setError('')
    const reader = new FileReader()
    reader.onload = e => {
      try {
        const { source: src, findings } = detectAndParse(e.target.result, file.name)
        setSource(src)
        setParsed(findings)
        setSelected(new Set(findings.map(f => f.id)))
        setStep('preview')
      } catch (err) {
        setError(err.message || 'Erro ao processar o arquivo.')
      } finally { setLoading(false) }
    }
    reader.onerror = () => { setError('Erro ao ler o arquivo.'); setLoading(false) }
    reader.readAsText(file)
  }

  function toggleAll() {
    setSelected(selected.size === parsed.length ? new Set() : new Set(parsed.map(f => f.id)))
  }

  function toggleOne(id) {
    const next = new Set(selected)
    next.has(id) ? next.delete(id) : next.add(id)
    setSelected(next)
  }

  function doImport() {
    const toImport = parsed.filter(f => selected.has(f.id)).map(({ _source, ...f }) => f)
    onImport(toImport)
    onClose()
  }

  const allChecked = parsed.length > 0 && selected.size === parsed.length

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-cyber-card border border-cyber-border rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-cyber-border shrink-0">
          <FileInput className="w-5 h-5 text-cyber-accent" />
          <div>
            <h2 className="text-base font-semibold text-slate-100">Import de Scanner</h2>
            <p className="text-xs text-slate-500">Burp · ZAP · Nessus · OpenVAS · Semgrep · Trivy · Grype</p>
          </div>
          <button onClick={onClose} className="ml-auto text-slate-500 hover:text-slate-300 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'upload' && (
          <div className="flex-1 flex flex-col items-center justify-center p-10 gap-6">
            <input ref={fileRef} type="file" accept=".xml,.csv,.nessus,.json,text/xml,text/csv,application/json" className="hidden"
              onChange={e => handleFile(e.target.files?.[0])} />

            <div
              className="w-full border-2 border-dashed border-cyber-border hover:border-cyber-accent/50 rounded-xl p-12 text-center cursor-pointer transition-colors group"
              onClick={() => fileRef.current?.click()}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); handleFile(e.dataTransfer.files?.[0]) }}
            >
              <Upload className="w-10 h-10 mx-auto mb-3 text-slate-600 group-hover:text-cyber-accent transition-colors" />
              <p className="text-slate-300 font-medium">Arraste o arquivo ou clique para selecionar</p>
              <p className="text-xs text-slate-600 mt-1">.xml · .csv · .json — auto-detecção de formato</p>
            </div>

            {loading && <p className="text-sm text-cyber-accent animate-pulse">Processando...</p>}
            {error && (
              <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg p-3 w-full">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-sm text-red-400">{error}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-2 text-xs text-slate-600 justify-center">
              <span className="px-2.5 py-1 rounded border border-cyber-border bg-cyber-bg">Burp Suite XML</span>
              <span className="px-2.5 py-1 rounded border border-cyber-border bg-cyber-bg">OWASP ZAP XML</span>
              <span className="px-2.5 py-1 rounded border border-cyber-border bg-cyber-bg">Nessus CSV</span>
              <span className="px-2.5 py-1 rounded border border-cyber-border bg-cyber-bg">OpenVAS XML</span>
              <span className="px-2.5 py-1 rounded border border-cyber-border bg-cyber-bg">Semgrep JSON</span>
              <span className="px-2.5 py-1 rounded border border-cyber-border bg-cyber-bg">Trivy JSON</span>
              <span className="px-2.5 py-1 rounded border border-cyber-border bg-cyber-bg">Grype JSON</span>
            </div>
          </div>
        )}

        {step === 'preview' && (
          <>
            {/* Toolbar */}
            <div className="flex items-center gap-3 px-5 py-2.5 border-b border-cyber-border/50 bg-cyber-bg/20 shrink-0">
              <span className="text-xs text-cyber-accent font-medium px-2 py-1 rounded bg-cyber-accent/10 border border-cyber-accent/20">
                {source}
              </span>
              <span className="text-xs text-slate-500">{parsed.length} findings detectados</span>
              <button
                className="ml-auto flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"
                onClick={toggleAll}
              >
                {allChecked
                  ? <CheckSquare className="w-3.5 h-3.5 text-cyber-accent" />
                  : <Square className="w-3.5 h-3.5" />}
                {allChecked ? 'Desmarcar todos' : 'Selecionar todos'}
              </button>
              <span className="text-xs text-slate-500">{selected.size} selecionados</span>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto divide-y divide-cyber-border/20">
              {parsed.map(f => (
                <label
                  key={f.id}
                  className={`flex items-start gap-3 px-5 py-3 cursor-pointer hover:bg-cyber-card/40 transition-colors ${selected.has(f.id) ? 'bg-cyber-accent/3' : ''}`}
                >
                  <input
                    type="checkbox"
                    className="accent-cyan-400 mt-1 shrink-0"
                    checked={selected.has(f.id)}
                    onChange={() => toggleOne(f.id)}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${SEV_CLS[f.severity] || SEV_CLS.info}`}>
                        {f.severity}
                      </span>
                      <span className="text-sm font-medium text-slate-200 truncate">{f.title}</span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500">
                      {f.targetName && <span className="font-mono truncate max-w-[200px]">{f.targetName}</span>}
                      {f.url && f.url !== f.targetName && (
                        <span className="font-mono truncate max-w-[220px] text-slate-600">{f.url}</span>
                      )}
                      {f.cves?.length > 0 && (
                        <span className="text-cyber-accent/70">{f.cves.join(', ')}</span>
                      )}
                    </div>
                    {f.description && (
                      <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-1">{f.description}</p>
                    )}
                  </div>
                </label>
              ))}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-cyber-border flex items-center justify-between shrink-0">
              <button
                className="text-xs text-slate-500 hover:text-slate-300"
                onClick={() => { setStep('upload'); setError('') }}
              >
                ← Voltar
              </button>
              <div className="flex gap-2">
                <button onClick={onClose} className="btn-secondary text-sm">Cancelar</button>
                <button
                  onClick={doImport}
                  disabled={selected.size === 0}
                  className="btn-primary text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Importar {selected.size} finding{selected.size !== 1 ? 's' : ''}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── SIEM / DefectDojo bulk export ────────────────────────────────────────────

function SiemExportMenu({ findings }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState('')

  async function push(target) {
    setBusy(target)
    setMsg('')
    try {
      if (target === 'defectdojo') await api.defectdojoExport(findings)
      else if (target === 'splunk') await api.splunkPush(findings)
      else if (target === 'elastic') await api.elasticPush(findings)
      setMsg(`✓ ${findings.length} findings enviados para ${target}`)
    } catch (e) {
      setMsg(`✗ ${e.message}`)
    } finally {
      setBusy(null)
      setTimeout(() => setMsg(''), 4000)
    }
    setOpen(false)
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="btn-secondary flex items-center gap-1.5 text-sm"
      >
        <Send size={14} /> SIEM Export
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 w-44 bg-cyber-panel border border-cyber-border rounded-lg shadow-xl z-20 py-1">
          {[
            { id: 'defectdojo', label: 'DefectDojo' },
            { id: 'splunk',     label: 'Splunk HEC' },
            { id: 'elastic',    label: 'Elasticsearch' },
          ].map(({ id, label }) => (
            <button
              key={id}
              onClick={() => push(id)}
              disabled={!!busy}
              className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-cyber-card hover:text-cyber-accent transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              {busy === id ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
              {label}
            </button>
          ))}
        </div>
      )}
      {msg && (
        <div className={`absolute right-0 top-full mt-1 text-xs px-3 py-1.5 rounded border z-20 whitespace-nowrap ${
          msg.startsWith('✓') ? 'text-green-400 border-green-500/30 bg-green-500/10' : 'text-red-400 border-red-500/30 bg-red-500/10'
        }`}>
          {msg}
        </div>
      )}
    </div>
  )
}

// ── Risk Matrix ───────────────────────────────────────────────────────────────

const LIKELIHOOD_LABELS = ['', 'Muito baixa', 'Baixa', 'Média', 'Alta', 'Muito alta']
const SEV_ORDER = ['critical', 'high', 'medium', 'low', 'info']

function riskLevel(sev, likelihood) {
  const sevScore = { critical: 5, high: 4, medium: 3, low: 2, info: 1 }[sev] ?? 1
  const l = Number(likelihood) || 1
  const score = sevScore * l
  if (score >= 20) return 'bg-red-600/70'
  if (score >= 12) return 'bg-orange-500/60'
  if (score >= 6)  return 'bg-yellow-500/50'
  if (score >= 3)  return 'bg-blue-500/40'
  return 'bg-slate-600/30'
}

function RiskMatrix({ findings, onEdit }) {
  const noLikelihood = findings.filter(f => !f.likelihood).length

  return (
    <div className="space-y-3">
      {noLikelihood > 0 && (
        <div className="card p-3 text-xs text-yellow-400/80 border-yellow-500/20 bg-yellow-500/5">
          {noLikelihood} finding{noLikelihood !== 1 ? 's' : ''} sem likelihood definido — aparece na coluna 1 (Muito baixa). Edite cada finding para definir.
        </div>
      )}
      <div className="card overflow-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="text-xs text-slate-600 font-normal p-2 text-right w-24">Impact ↓ / Likelihood →</th>
              {LIKELIHOOD_LABELS.slice(1).map((l, i) => (
                <th key={i} className="text-[10px] text-slate-500 font-normal p-2 text-center w-32">{i+1}. {l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SEV_ORDER.map(sev => {
              const sevFindings = findings.filter(f => f.severity === sev)
              return (
                <tr key={sev} className="border-t border-cyber-border/30">
                  <td className="p-2 text-right">
                    <span className={'badge text-[10px] ' + (SEVERITY[sev]?.cls ?? '')}>{SEVERITY[sev]?.label ?? sev}</span>
                  </td>
                  {[1,2,3,4,5].map(l => {
                    const cell = sevFindings.filter(f => (Number(f.likelihood) || 1) === l)
                    return (
                      <td key={l} className={`p-1 text-center ${riskLevel(sev, l)}`}>
                        {cell.length === 0 ? (
                          <span className="text-slate-700 text-xs">—</span>
                        ) : (
                          <div className="flex flex-col gap-0.5 items-center">
                            {cell.slice(0, 3).map(f => (
                              <button
                                key={f.id}
                                onClick={() => onEdit(f)}
                                className="text-[10px] bg-cyber-card/80 hover:bg-cyber-card border border-cyber-border rounded px-1 py-0.5 text-slate-200 truncate max-w-[110px] transition-colors"
                                title={f.title}
                              >
                                {f.title}
                              </button>
                            ))}
                            {cell.length > 3 && (
                              <span className="text-[10px] text-slate-500">+{cell.length - 3} mais</span>
                            )}
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
        {/* Legend */}
        <div className="px-4 py-2 border-t border-cyber-border flex gap-4 flex-wrap">
          {[
            { cls: 'bg-red-600/70',    label: 'Crítico' },
            { cls: 'bg-orange-500/60', label: 'Alto' },
            { cls: 'bg-yellow-500/50', label: 'Médio' },
            { cls: 'bg-blue-500/40',   label: 'Baixo' },
            { cls: 'bg-slate-600/30',  label: 'Info' },
          ].map(({ cls, label }) => (
            <span key={label} className="flex items-center gap-1.5 text-[10px] text-slate-500">
              <span className={`inline-block w-3 h-3 rounded-sm ${cls}`} />{label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Kanban Board ──────────────────────────────────────────────────────────────

const KANBAN_COLS = [
  { id: 'open',      label: 'Open' },
  { id: 'triaging',  label: 'Triaging' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'reported',  label: 'Reported' },
  { id: 'resolved',  label: 'Resolved' },
  { id: 'wont_fix',  label: "Won't Fix / Dup" },
]

function KanbanBoard({ findings, onEdit, onStatusChange }) {
  const byStatus = {}
  KANBAN_COLS.forEach(c => { byStatus[c.id] = [] })
  findings.forEach(f => {
    const key = f.status === 'duplicate' ? 'wont_fix' : (f.status || 'open')
    if (byStatus[key]) byStatus[key].push(f)
    else byStatus['open'].push(f)
  })

  const colHeaderCls = {
    open:      'border-slate-600/40 bg-slate-700/20',
    triaging:  'border-yellow-600/30 bg-yellow-600/10',
    confirmed: 'border-red-600/30 bg-red-600/10',
    reported:  'border-blue-600/30 bg-blue-600/10',
    resolved:  'border-green-600/30 bg-green-600/10',
    wont_fix:  'border-slate-600/30 bg-slate-700/10',
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {KANBAN_COLS.map(col => {
        const cards = byStatus[col.id] ?? []
        return (
          <div key={col.id} className="flex-shrink-0 w-56">
            <div className={`flex items-center justify-between px-3 py-2 rounded-t-md border-b-0 border ${colHeaderCls[col.id]}`}>
              <span className="text-xs font-semibold text-slate-300">{col.label}</span>
              <span className="text-[10px] text-slate-500 bg-cyber-panel rounded-full px-1.5 py-0.5">{cards.length}</span>
            </div>
            <div className={`space-y-2 p-2 rounded-b-md border border-t-0 ${colHeaderCls[col.id]} min-h-[120px]`}>
              {cards.map(f => (
                <div
                  key={f.id}
                  className="bg-cyber-card border border-cyber-border rounded-md p-2.5 cursor-pointer hover:border-cyber-accent/40 transition-colors group"
                  onClick={() => onEdit(f)}
                >
                  <div className="flex items-start justify-between gap-1 mb-1.5">
                    <span className={'badge text-[9px] ' + (SEVERITY[f.severity]?.cls ?? '')}>
                      {SEVERITY[f.severity]?.label ?? f.severity}
                    </span>
                    {f.scope && (
                      <span className="text-[9px] text-slate-600">{f.scope}</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-200 leading-snug line-clamp-2 group-hover:text-cyber-accent transition-colors">{f.title}</p>
                  {f.targetName && (
                    <p className="text-[10px] text-slate-600 mt-1 truncate">{f.targetName}</p>
                  )}
                  {(f.labels ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-0.5 mt-1">
                      {(f.labels ?? []).slice(0, 2).map(label => (
                        <span key={label} className="text-[8px] px-1 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                          #{label}
                        </span>
                      ))}
                      {(f.labels ?? []).length > 2 && (
                        <span className="text-[8px] text-slate-600">+{(f.labels ?? []).length - 2}</span>
                      )}
                    </div>
                  )}
                  {f.dueDate && (() => {
                    const s = getSlaStatus(f.dueDate)
                    return s !== 'none' ? (
                      <span className={`inline-block mt-1 text-[9px] px-1 py-0.5 rounded border ${SLA_META[s].cls}`}>{SLA_META[s].label}</span>
                    ) : null
                  })()}
                  <div className="flex gap-1 mt-1.5 flex-wrap">
                    {KANBAN_COLS.filter(c => c.id !== col.id && c.id !== 'wont_fix').slice(0, 3).map(target => (
                      <button
                        key={target.id}
                        onClick={e => { e.stopPropagation(); onStatusChange(f.id, target.id) }}
                        className="text-[9px] text-slate-600 hover:text-cyber-accent transition-colors"
                        title={`Mover para ${target.label}`}
                      >
                        → {target.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Analytics View ────────────────────────────────────────────────────────────

function AnalyticsView({ findings, targets }) {
  const byType = {}
  const byScope = {}
  const byStatus = {}
  const byTarget = {}
  const byMonth = {}

  findings.forEach(f => {
    const type = f.vulnType === 'Custom' ? (f.vulnTypeCustom || 'Unknown') : (f.vulnType || 'Unknown')
    const scope = f.scope || 'unknown'
    const status = f.status || 'open'
    const target = f.targetName || 'Unlinked'
    const month = f.createdAt ? f.createdAt.slice(0, 7) : 'unknown'

    byType[type] = (byType[type] || 0) + 1
    byScope[scope] = (byScope[scope] || 0) + 1
    byStatus[status] = (byStatus[status] || 0) + 1
    byTarget[target] = (byTarget[target] || 0) + 1
    byMonth[month] = (byMonth[month] || 0) + 1
  })

  const topTypes = Object.entries(byType).sort((a, b) => b[1] - a[1]).slice(0, 8)
  const topTargets = Object.entries(byTarget).sort((a, b) => b[1] - a[1]).slice(0, 6)
  const timeToFix = findings
    .filter(f => f.status === 'resolved' && f.createdAt && f.updatedAt)
    .map(f => {
      const created = new Date(f.createdAt)
      const resolved = new Date(f.updatedAt)
      return Math.ceil((resolved - created) / (1000 * 60 * 60 * 24))
    })
  const avgDays = timeToFix.length > 0 ? Math.round(timeToFix.reduce((a, b) => a + b, 0) / timeToFix.length) : 0

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Vulnerability Types */}
        <div className="card p-4">
          <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3">Top Tipos de Vulnerabilidade</h3>
          <div className="space-y-2">
            {topTypes.map(([type, count]) => {
              const pct = Math.round((count / findings.length) * 100)
              return (
                <div key={type} className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-300 truncate" title={type}>{type}</p>
                    <div className="h-1.5 bg-cyber-panel rounded-full overflow-hidden mt-0.5">
                      <div className="h-full bg-cyber-accent/70" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <span className="text-xs text-slate-500 whitespace-nowrap">{count}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Scope Distribution */}
        <div className="card p-4">
          <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3">Distribuição por Scope</h3>
          <div className="space-y-1.5">
            {Object.entries(byScope).sort((a, b) => b[1] - a[1]).map(([scope, count]) => {
              const scopeLabel = scopeById(scope).label
              const pct = Math.round((count / findings.length) * 100)
              return (
                <div key={scope} className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400 flex-1">{scopeLabel}</span>
                  <span className="text-slate-600">{count}</span>
                  <span className="w-8 text-right text-slate-700">{pct}%</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Status Distribution */}
        <div className="card p-4">
          <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3">Distribuição por Status</h3>
          <div className="space-y-1.5">
            {Object.entries(byStatus).sort((a, b) => b[1] - a[1]).map(([s, count]) => {
              const statusLabel = STATUS[s]?.label || s
              const pct = Math.round((count / findings.length) * 100)
              return (
                <div key={s} className="flex items-center gap-2 text-xs">
                  <span className={'badge inline-block ' + (STATUS[s]?.color ?? '')} style={{ fontSize: '9px' }}>
                    {statusLabel}
                  </span>
                  <span className="flex-1 text-slate-600 text-right">{count} ({pct}%)</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Targets */}
        <div className="card p-4">
          <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3">Alvos Mais Afetados</h3>
          <div className="space-y-2">
            {topTargets.map(([target, count]) => {
              const maxCount = Math.max(...topTargets.map(t => t[1]))
              const pct = Math.round((count / maxCount) * 100)
              return (
                <div key={target} className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-300 truncate" title={target}>{target || '(Sem vínculo)'}</p>
                    <div className="h-2 bg-cyber-panel rounded-full overflow-hidden mt-0.5">
                      <div className="h-full bg-orange-500/70" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <span className="text-xs text-slate-500 w-6 text-right">{count}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Key Metrics */}
        <div className="card p-4 space-y-3">
          <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Métricas Principais</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-slate-600 text-xs">Abertos</p>
              <p className="text-xl font-semibold text-slate-100">{byStatus['open'] || 0}</p>
            </div>
            <div>
              <p className="text-slate-600 text-xs">Resolvidos</p>
              <p className="text-xl font-semibold text-green-400">{byStatus['resolved'] || 0}</p>
            </div>
            <div>
              <p className="text-slate-600 text-xs">Taxa de Resolução</p>
              <p className="text-lg font-semibold text-cyber-accent">
                {findings.length > 0 ? Math.round(((byStatus['resolved'] || 0) / findings.length) * 100) : 0}%
              </p>
            </div>
            <div>
              <p className="text-slate-600 text-xs">Média de Dias</p>
              <p className="text-lg font-semibold text-yellow-400">{avgDays}d</p>
            </div>
          </div>
          <div className="pt-2 border-t border-cyber-border text-xs text-slate-500">
            <p>• {findings.length} total de findings</p>
            <p>• {Object.keys(byTarget).length} alvos</p>
            <p>• {Object.keys(byType).length} tipos de vulnerabilidade</p>
          </div>
        </div>
      </div>

      {/* Timeline */}
      {Object.keys(byMonth).length > 1 && (
        <div className="card p-4">
          <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3">Timeline (Findings por Mês)</h3>
          <div className="flex items-end gap-1 h-20">
            {Object.entries(byMonth)
              .sort((a, b) => a[0].localeCompare(b[0]))
              .slice(-12)
              .map(([month, count]) => {
                const maxCount = Math.max(...Object.values(byMonth))
                const pct = (count / maxCount) * 100
                return (
                  <div
                    key={month}
                    className="flex-1 bg-cyber-accent/70 rounded-t-sm hover:bg-cyber-accent transition-colors group relative cursor-default"
                    style={{ height: `${Math.max(5, pct)}%` }}
                    title={`${month}: ${count} findings`}
                  >
                    <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] text-slate-600 group-hover:text-slate-400 transition-colors pointer-events-none">
                      {count}
                    </span>
                  </div>
                )
              })}
          </div>
          <div className="flex justify-between text-[10px] text-slate-600 mt-1 px-1">
            <span>12 meses atrás</span>
            <span>Hoje</span>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Main Findings component ───────────────────────────────────────────────────

export default function Findings({ activeProject = 'all' }) {
  const [findings, setFindings]         = useLocalStorage('pa::findings', [])
  const [targets]                        = useLocalStorage('pa::targets', [])
  const [projects]                       = useLocalStorage('pa::projects', [])
  const [query, setQuery]               = useState('')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [scopeFilter, setScopeFilter]   = useState('all')
  const [editing, setEditing]           = useState(null)
  const [showImport, setShowImport]     = useState(false)
  const [triaging, setTriaging]         = useState(false)
  const [triageError, setTriageError]   = useState('')
  const [selected, setSelected]         = useState(new Set())
  const [slaFilter, setSlaFilter]       = useState('all')
  const [complianceFilter, setComplianceFilter] = useState('all')
  const [viewMode, setViewMode]         = useState('table')

  const activeProjectObj = useMemo(() =>
    projects.find(p => p.id === activeProject) || null
  , [projects, activeProject])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return findings.filter(f => {
      if (activeProject !== 'all' && f.project_id !== activeProject) return false
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false
      if (statusFilter   !== 'all' && f.status   !== statusFilter)   return false
      if (scopeFilter    !== 'all' && f.scope     !== scopeFilter)    return false
      if (slaFilter !== 'all') {
        const sla = getSlaStatus(f.dueDate)
        if (slaFilter === 'has_sla' && sla === 'none') return false
        else if (slaFilter !== 'has_sla' && sla !== slaFilter) return false
      }
      if (complianceFilter !== 'all' && !(f.compliance ?? []).includes(complianceFilter)) return false
      if (!q) return true
      const cveStr = (f.cves ?? []).join(' ')
      const cweStr = (f.cwes ?? []).join(' ')
      return [
        f.title, f.vulnType, f.vulnTypeCustom, f.url,
        f.targetName, f.description, f.affectedComponent,
        cveStr, cweStr,
      ].some(v => (v || '').toLowerCase().includes(q))
    }).sort((a, b) => {
      const slaA = getSlaStatus(a.dueDate)
      const slaB = getSlaStatus(b.dueDate)
      const slaPrio = { overdue: 0, due_soon: 1, ok: 2, none: 3 }
      if (slaPrio[slaA] !== slaPrio[slaB]) return slaPrio[slaA] - slaPrio[slaB]
      const sa = SEVERITY[a.severity]?.score ?? 0
      const sb = SEVERITY[b.severity]?.score ?? 0
      if (sb !== sa) return sb - sa
      return (b.updatedAt || '').localeCompare(a.updatedAt || '')
    })
  }, [findings, query, severityFilter, statusFilter, scopeFilter, slaFilter, complianceFilter, activeProject])

  function startNew() {
    setEditing({ ...emptyForm, project_id: activeProject !== 'all' ? activeProject : '' })
  }

  function save() {
    if (!editing.title.trim()) { alert('Título é obrigatório.'); return }
    const now = new Date().toISOString()
    const target = targets.find(t => t.id === editing.targetId)
    const targetName = target ? target.name : editing.targetName
    if (editing.id) {
      setFindings(prev => prev.map(f =>
        f.id === editing.id ? { ...editing, targetName, updatedAt: now } : f
      ))
    } else {
      const item = {
        ...editing,
        id: uid('fnd'),
        targetName,
        createdAt: now,
        updatedAt: now,
        project_id: editing.project_id || (activeProject !== 'all' ? activeProject : ''),
      }
      setFindings(prev => [item, ...prev])
    }
    setEditing(null)
  }

  function remove(id) {
    if (!confirm('Remover este finding?')) return
    setFindings(prev => prev.filter(f => f.id !== id))
  }

  function toggleSelect(id) {
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    if (selected.size === filtered.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(filtered.map(f => f.id)))
    }
  }

  function bulkSetStatus(status) {
    const now = new Date().toISOString()
    setFindings(prev => prev.map(f => selected.has(f.id) ? { ...f, status, updatedAt: now } : f))
  }

  function bulkSetSeverity(severity) {
    const now = new Date().toISOString()
    setFindings(prev => prev.map(f => selected.has(f.id) ? { ...f, severity, updatedAt: now } : f))
  }

  function bulkDelete() {
    if (!confirm(`Remover ${selected.size} findings selecionados?`)) return
    setFindings(prev => prev.filter(f => !selected.has(f.id)))
    setSelected(new Set())
  }

  function bulkExport() {
    const data = findings.filter(f => selected.has(f.id))
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `findings-export-${Date.now()}.json`; a.click()
    URL.revokeObjectURL(url)
  }

  function handleImport(newFindings) {
    const now = new Date().toISOString()
    const projId = activeProject !== 'all' ? activeProject : ''
    const items = newFindings.map(f => ({
      ...f,
      id: uid('fnd'),
      createdAt: f.createdAt || now,
      updatedAt: now,
      project_id: f.project_id || projId,
    }))
    setFindings(prev => [...items, ...prev])
  }

  // Stats
  const stats = useMemo(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 }
    findings.forEach(f => { if (counts[f.severity] !== undefined) counts[f.severity]++ })
    return counts
  }, [findings])

  return (
    <>
      {showImport && (
        <ImportModal onClose={() => setShowImport(false)} onImport={handleImport} />
      )}

      <PageHeader
        icon={Bug}
        title="Findings"
        subtitle={activeProjectObj
          ? `Projeto: ${activeProjectObj.name} — ${filtered.length} finding${filtered.length !== 1 ? 's' : ''}`
          : "Vulnerabilidades identificadas — suporte a CVE/CWE, NIST NVD, upload de evidências e contexto corporativo"
        }
        actions={
          <div className="flex items-center gap-2">
            <SiemExportMenu findings={filtered} />
            <button onClick={() => setShowImport(true)} className="btn-secondary flex items-center gap-1.5 text-sm">
              <FileInput size={15} /> Import Scanner
            </button>
            <button onClick={startNew} className="btn-primary">
              <Plus size={16} /> Novo finding
            </button>
          </div>
        }
      />

      {/* Stats bar */}
      {findings.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {Object.entries(stats).filter(([, n]) => n > 0).map(([sev, n]) => (
            <span key={sev} className={'badge text-xs ' + SEVERITY[sev]?.cls}>
              {n} {SEVERITY[sev]?.label}
            </span>
          ))}
          <span className="badge text-xs bg-slate-700/30 text-slate-400 border border-slate-600/40">
            {findings.length} total
          </span>
        </div>
      )}

      {/* Filter bar */}
      <div className="card p-4 mb-4">
        {/* Quick filters */}
        <div className="flex flex-wrap gap-2 mb-3 pb-3 border-b border-cyber-border">
          <span className="text-xs text-slate-600">Filtros rápidos:</span>
          <button
            onClick={() => {
              setSeverityFilter('critical')
              setStatusFilter('open')
              setScopeFilter('all')
              setSlaFilter('all')
              setComplianceFilter('all')
            }}
            className="text-xs px-2 py-1 rounded border border-red-600/30 text-red-400 hover:bg-red-600/10 transition-colors"
            title="Abertos + Críticos"
          >
            🔴 Críticos
          </button>
          <button
            onClick={() => {
              setSeverityFilter('all')
              setStatusFilter('open')
              setScopeFilter('all')
              setSlaFilter('due_soon')
              setComplianceFilter('all')
            }}
            className="text-xs px-2 py-1 rounded border border-yellow-600/30 text-yellow-400 hover:bg-yellow-600/10 transition-colors"
            title="Status aberto + SLA vencendo"
          >
            ⏰ Due Soon
          </button>
          <button
            onClick={() => {
              setSeverityFilter('all')
              setStatusFilter('triaging')
              setScopeFilter('all')
              setSlaFilter('all')
              setComplianceFilter('all')
            }}
            className="text-xs px-2 py-1 rounded border border-blue-600/30 text-blue-400 hover:bg-blue-600/10 transition-colors"
            title="Em triagem"
          >
            🔍 Triaging
          </button>
          <button
            onClick={() => {
              setSeverityFilter('all')
              setStatusFilter('reported')
              setScopeFilter('all')
              setSlaFilter('all')
              setComplianceFilter('all')
            }}
            className="text-xs px-2 py-1 rounded border border-purple-600/30 text-purple-400 hover:bg-purple-600/10 transition-colors"
            title="Reportados (aguardando resposta)"
          >
            📬 Reported
          </button>
          <button
            onClick={() => {
              setSeverityFilter('all')
              setStatusFilter('all')
              setScopeFilter('all')
              setSlaFilter('all')
              setComplianceFilter('all')
              setQuery('')
            }}
            className="text-xs px-2 py-1 rounded border border-slate-600/30 text-slate-400 hover:bg-slate-600/10 transition-colors"
            title="Limpar filtros"
          >
            ✕ Limpar
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-2 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              className="input pl-9"
              placeholder="Buscar por título, tipo, CVE, URL..."
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <select className="input" value={severityFilter} onChange={e => setSeverityFilter(e.target.value)}>
              <option value="all">Severidade: todas</option>
              {Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <select className="input" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="all">Status: todos</option>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <select className="input" value={scopeFilter} onChange={e => setScopeFilter(e.target.value)}>
              <option value="all">Scope: todos</option>
              {SCOPES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div className="md:col-span-1">
            <select className="input text-xs" value={slaFilter} onChange={e => setSlaFilter(e.target.value)}>
              <option value="all">SLA: todos</option>
              <option value="overdue">Overdue</option>
              <option value="due_soon">Due soon</option>
              <option value="ok">On track</option>
              <option value="has_sla">Com SLA</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <select className="input text-xs" value={complianceFilter} onChange={e => setComplianceFilter(e.target.value)}>
              <option value="all">OWASP: todos</option>
              {OWASP_TOP10.map(o => <option key={o.id} value={o.id}>{o.id}</option>)}
            </select>
          </div>
          <div className="md:col-span-1 flex items-center gap-2">
            <span className="text-xs text-slate-500 whitespace-nowrap">{filtered.length} itens</span>
            <div className="ml-auto flex gap-1">
              {[
                { id: 'table',    icon: '⊞', title: 'Tabela' },
                { id: 'kanban',   icon: '▥', title: 'Kanban' },
                { id: 'matrix',   icon: '⊟', title: 'Risk Matrix' },
                { id: 'analytics', icon: '📊', title: 'Analytics' },
              ].map(v => (
                <button
                  key={v.id}
                  onClick={() => setViewMode(v.id)}
                  title={v.title}
                  className={`text-xs px-1.5 py-0.5 rounded transition-colors ${viewMode === v.id ? 'text-cyber-accent' : 'text-slate-600 hover:text-slate-400'}`}
                >
                  {v.icon}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Table / Matrix */}
      {filtered.length === 0 ? (
        <div className="card p-10 text-center text-slate-400">
          {findings.length === 0
            ? 'Nenhum finding registrado. Comece adicionando suas descobertas.'
            : 'Nenhum finding corresponde aos filtros.'}
        </div>
      ) : viewMode === 'matrix' ? (
        <RiskMatrix
          findings={filtered}
          onEdit={f => setEditing({ ...emptyForm, ...f, cves: f.cves ?? [], cwes: f.cwes ?? [], pocImages: f.pocImages ?? [], comments: f.comments ?? [], retests: f.retests ?? [], compliance: f.compliance ?? [] })}
        />
      ) : viewMode === 'kanban' ? (
        <KanbanBoard
          findings={filtered}
          onEdit={f => setEditing({ ...emptyForm, ...f, cves: f.cves ?? [], cwes: f.cwes ?? [], pocImages: f.pocImages ?? [], comments: f.comments ?? [], retests: f.retests ?? [], compliance: f.compliance ?? [] })}
          onStatusChange={(id, status) => {
            const now = new Date().toISOString()
            setFindings(prev => prev.map(f => f.id === id ? { ...f, status, updatedAt: now } : f))
          }}
        />
      ) : viewMode === 'analytics' ? (
        <AnalyticsView findings={filtered} targets={targets} />
      ) : (
        <div className="card overflow-hidden">
          {/* Bulk action bar */}
          {selected.size > 0 && (
            <div className="flex items-center gap-3 px-4 py-2.5 bg-cyber-accent/10 border-b border-cyber-accent/20 flex-wrap">
              <span className="text-xs text-cyber-accent font-medium">{selected.size} selecionado{selected.size !== 1 ? 's' : ''}</span>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  className="input text-xs py-1 px-2 h-auto"
                  defaultValue=""
                  onChange={e => { if (e.target.value) { bulkSetStatus(e.target.value); e.target.value = '' } }}
                >
                  <option value="" disabled>Status →</option>
                  {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <select
                  className="input text-xs py-1 px-2 h-auto"
                  defaultValue=""
                  onChange={e => { if (e.target.value) { bulkSetSeverity(e.target.value); e.target.value = '' } }}
                >
                  <option value="" disabled>Severity →</option>
                  {Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <input
                  type="date"
                  className="input text-xs py-1 px-2 h-auto"
                  onChange={e => {
                    if (e.target.value) {
                      const now = new Date().toISOString()
                      setFindings(prev => prev.map(f => selected.has(f.id) ? { ...f, dueDate: e.target.value, updatedAt: now } : f))
                      e.target.value = ''
                    }
                  }}
                  title="Definir prazo de retest para selecionados"
                />
                <button onClick={bulkExport} className="btn-ghost text-xs py-1 px-2 flex items-center gap-1">
                  <Copy size={11} /> Export JSON
                </button>
                <button onClick={bulkDelete} className="btn-ghost text-xs py-1 px-2 text-red-400 hover:bg-red-500/10 flex items-center gap-1">
                  <Trash2 size={11} /> Deletar
                </button>
              </div>
              <button onClick={() => setSelected(new Set())} className="ml-auto btn-ghost text-xs py-1 px-2 text-slate-500">
                <X size={11} />
              </button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-cyber-border bg-cyber-panel/50">
                  <th className="px-3 py-2 w-8">
                    <button onClick={toggleSelectAll} className="text-slate-500 hover:text-slate-300 transition-colors">
                      {selected.size > 0 && selected.size === filtered.length
                        ? <CheckSquare size={13} className="text-cyber-accent" />
                        : <Square size={13} />}
                    </button>
                  </th>
                  <th className="px-4 py-2 w-24">Sev.</th>
                  <th className="px-4 py-2">Título / URL</th>
                  <th className="px-4 py-2 w-36">Scope</th>
                  <th className="px-4 py-2 w-36">Tipo</th>
                  <th className="px-4 py-2 w-28">CVEs</th>
                  <th className="px-4 py-2 w-24">Status</th>
                  <th className="px-4 py-2 w-28">Atualizado</th>
                  <th className="px-4 py-2 w-20"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(f => (
                  <FindingRow
                    key={f.id}
                    finding={f}
                    selected={selected.has(f.id)}
                    onToggleSelect={() => toggleSelect(f.id)}
                    onEdit={() => setEditing({ ...emptyForm, ...f, cves: f.cves ?? [], cwes: f.cwes ?? [], pocImages: f.pocImages ?? [], comments: f.comments ?? [], retests: f.retests ?? [], compliance: f.compliance ?? [] })}
                    onRemove={() => remove(f.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && (
        <FindingModal
          editing={editing}
          setEditing={setEditing}
          targets={targets}
          onClose={() => setEditing(null)}
          onSave={save}
          allFindings={findings}
        />
      )}
    </>
  )
}

// ── Table row ─────────────────────────────────────────────────────────────────

function FindingRow({ finding: f, onEdit, onRemove, selected, onToggleSelect }) {
  const cves = f.cves ?? []
  const displayType = f.vulnType === 'Custom' ? (f.vulnTypeCustom || 'Custom') : (f.vulnType || '—')

  return (
    <tr className={`border-b border-cyber-border last:border-0 hover:bg-cyber-panel/30 ${selected ? 'bg-cyber-accent/5' : ''}`}>
      <td className="px-3 py-3">
        <button onClick={onToggleSelect} className="text-slate-500 hover:text-slate-300 transition-colors">
          {selected ? <CheckSquare size={13} className="text-cyber-accent" /> : <Square size={13} />}
        </button>
      </td>
      <td className="px-4 py-3">
        <span className={'badge ' + (SEVERITY[f.severity]?.cls ?? '')}>
          {SEVERITY[f.severity]?.label ?? f.severity}
        </span>
      </td>
      <td className="px-4 py-3">
        <button
          onClick={onEdit}
          className="text-slate-100 hover:text-cyber-accent text-left font-medium leading-snug"
        >
          {f.title}
        </button>
        {f.url && (
          <div className="text-xs text-cyber-accent/60 truncate max-w-xs mt-0.5">{f.url}</div>
        )}
        {f.affectedComponent && (
          <div className="text-xs text-slate-500 truncate max-w-xs">{f.affectedComponent}</div>
        )}
        {(f.pocImages ?? []).length > 0 && (
          <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 mt-0.5">
            <Image size={9} /> {f.pocImages.length} POC
          </span>
        )}
        {(f.labels ?? []).length > 0 && (
          <div className="flex flex-wrap gap-0.5 mt-1">
            {(f.labels ?? []).slice(0, 2).map(label => (
              <span key={label} className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                #{label}
              </span>
            ))}
            {(f.labels ?? []).length > 2 && (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-700/20 text-slate-400">
                +{(f.labels ?? []).length - 2}
              </span>
            )}
          </div>
        )}
      </td>
      <td className="px-4 py-3">
        {f.scope && <ScopeBadge scopeId={f.scope} />}
      </td>
      <td className="px-4 py-3 text-slate-300 text-xs">{displayType}</td>
      <td className="px-4 py-3">
        {cves.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {cves.slice(0, 2).map(id => (
              <span key={id} className="chip font-mono text-[10px] text-cyber-accent border-cyber-accent/20">
                {id}
              </span>
            ))}
            {cves.length > 2 && (
              <span className="chip text-[10px] text-slate-500">+{cves.length - 2}</span>
            )}
          </div>
        ) : (
          <span className="text-slate-600 text-xs">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <span className={'badge ' + (STATUS[f.status]?.color ?? '')}>
          {STATUS[f.status]?.label ?? f.status}
        </span>
      </td>
      <td className="px-4 py-3 text-xs text-slate-500">
        <div>{formatDate(f.updatedAt)}</div>
        {f.dueDate && (() => {
          const s = getSlaStatus(f.dueDate)
          return s !== 'none' ? (
            <span className={`inline-block mt-0.5 text-[10px] px-1 py-0.5 rounded border ${SLA_META[s].cls}`}>
              {s === 'overdue' ? '⚠ ' : ''}{SLA_META[s].label}
            </span>
          ) : null
        })()}
      </td>
      <td className="px-4 py-3 text-right whitespace-nowrap">
        <button onClick={onEdit}   className="btn-ghost p-1.5 text-xs"><Edit3 size={13} /></button>
        <button onClick={onRemove} className="btn-ghost p-1.5 text-xs text-red-400 hover:bg-red-500/10"><Trash2 size={13} /></button>
      </td>
    </tr>
  )
}

// ── OCR Section (used inside FindingModal evidence tab) ───────────────────────

function OcrSection({ pocImages, onInsertText }) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [ocrResult, setOcrResult]         = useState(null)   // { text, char_count } | null
  const [ocrLoading, setOcrLoading]       = useState(false)
  const [ocrWarning, setOcrWarning]       = useState('')
  const [copied, setCopied]               = useState(false)

  const port = window.location.port
  const base = port === '5173' ? 'http://localhost:5000' : ''

  async function runOcr() {
    setOcrWarning('')
    setOcrResult(null)

    // Check backend availability first (2s timeout)
    try {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 2000)
      const statusRes = await fetch(`${base}/api/ocr/status`, { signal: ctrl.signal })
      clearTimeout(timer)
      const statusData = await statusRes.json()
      if (!statusData.available) {
        setOcrWarning('Backend necessário para OCR')
        return
      }
    } catch {
      setOcrWarning('Backend necessário para OCR')
      return
    }

    const token = localStorage.getItem('pa::auth::token')
    const img = pocImages[selectedIndex]
    if (!img) return

    setOcrLoading(true)
    try {
      const res = await fetch(`${base}/api/ocr/extract`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ image_b64: img.dataUrl }),
      })
      if (!res.ok) {
        let detail = `HTTP ${res.status}`
        try { const j = await res.json(); detail = j.detail || detail } catch {}
        setOcrWarning(`Erro OCR: ${detail}`)
        return
      }
      const data = await res.json()
      setOcrResult(data)
    } catch (err) {
      setOcrWarning(`Erro OCR: ${err.message || String(err)}`)
    } finally {
      setOcrLoading(false)
    }
  }

  function copyText() {
    if (!ocrResult?.text) return
    navigator.clipboard.writeText(ocrResult.text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <div className="border border-cyber-border/40 rounded-md p-3 space-y-3 bg-cyber-panel/30">
      <div>
        <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 mb-0.5">
          <ScanText size={12} className="text-cyber-accent" />
          Extração OCR
        </div>
        <p className="text-[11px] text-slate-500">Extraia texto de screenshots automaticamente</p>
      </div>

      <div className="flex items-center gap-2">
        <select
          className="input text-xs flex-1"
          value={selectedIndex}
          onChange={e => { setSelectedIndex(Number(e.target.value)); setOcrResult(null); setOcrWarning('') }}
        >
          {pocImages.map((img, i) => (
            <option key={img.id} value={i}>{i + 1}. {img.name}</option>
          ))}
        </select>
        <button
          onClick={runOcr}
          disabled={ocrLoading}
          className="btn-secondary text-xs flex items-center gap-1 disabled:opacity-60 whitespace-nowrap"
        >
          {ocrLoading ? (
            <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
          ) : (
            <ScanText size={12} />
          )}
          Extrair texto (OCR)
        </button>
      </div>

      {ocrWarning && (
        <p className="text-xs text-yellow-400 flex items-center gap-1 bg-yellow-900/10 border border-yellow-700/20 rounded px-2 py-1">
          <AlertTriangle size={10} /> {ocrWarning}
        </p>
      )}

      {ocrResult && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-500">{ocrResult.char_count} caracteres extraídos</span>
            <div className="flex items-center gap-1">
              <button
                onClick={copyText}
                className="btn-ghost p-1 text-xs flex items-center gap-1"
                title="Copiar texto"
              >
                {copied ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
              <button
                onClick={() => onInsertText(ocrResult.text)}
                className="btn-secondary text-xs px-2 py-1"
              >
                Inserir nas notas
              </button>
            </div>
          </div>
          <textarea
            readOnly
            value={ocrResult.text}
            className="input min-h-[120px] font-mono text-xs resize-y bg-cyber-bg/60"
          />
        </div>
      )}
    </div>
  )
}

// ── Modal ─────────────────────────────────────────────────────────────────────

const RETEST_RESULTS = [
  { value: 'confirmed_fixed',   label: 'Confirmado corrigido', cls: 'text-green-400' },
  { value: 'still_vulnerable',  label: 'Ainda vulnerável',     cls: 'text-red-400' },
  { value: 'partial_fix',       label: 'Correção parcial',     cls: 'text-yellow-400' },
  { value: 'not_tested',        label: 'Não testado',          cls: 'text-slate-400' },
]

function RetestTab({ retests, onUpdate }) {
  const [date, setDate]   = useState(() => new Date().toISOString().slice(0, 10))
  const [result, setResult] = useState('not_tested')
  const [tester, setTester] = useState('')
  const [notes, setNotes] = useState('')

  function addRetest() {
    const entry = {
      id: Date.now().toString(),
      date,
      result,
      tester: tester.trim() || 'me',
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    }
    onUpdate([...retests, entry])
    setNotes('')
  }

  function removeRetest(id) {
    onUpdate(retests.filter(r => r.id !== id))
  }

  const latestResult = retests.length > 0 ? retests[retests.length - 1].result : null
  const latestCls = RETEST_RESULTS.find(r => r.value === latestResult)?.cls ?? 'text-slate-400'

  return (
    <div className="space-y-4">
      {latestResult && (
        <div className={`text-xs font-medium ${latestCls} flex items-center gap-1.5`}>
          <RotateCcw size={11} />
          Último retest: {RETEST_RESULTS.find(r => r.value === latestResult)?.label}
        </div>
      )}

      {/* History */}
      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
        {retests.length === 0 && (
          <div className="text-xs text-slate-600 text-center py-4">Nenhum retest registrado</div>
        )}
        {retests.map(r => {
          const res = RETEST_RESULTS.find(x => x.value === r.result)
          return (
            <div key={r.id} className="bg-cyber-panel/50 rounded-md p-3 group flex gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-[10px] font-medium ${res?.cls ?? 'text-slate-400'}`}>{res?.label ?? r.result}</span>
                  <span className="text-[10px] text-slate-600">{r.date}</span>
                  {r.tester && <span className="text-[10px] text-slate-600">por {r.tester}</span>}
                </div>
                {r.notes && <p className="text-xs text-slate-400 break-words">{r.notes}</p>}
              </div>
              <button onClick={() => removeRetest(r.id)} className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition-all shrink-0">
                <Trash2 size={10} />
              </button>
            </div>
          )
        })}
      </div>

      {/* Add retest */}
      <div className="border-t border-cyber-border pt-3 space-y-3">
        <p className="text-xs text-slate-500 font-medium">Novo retest</p>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="label">Data</label>
            <input type="date" className="input text-xs" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div>
            <label className="label">Resultado</label>
            <select className="input text-xs" value={result} onChange={e => setResult(e.target.value)}>
              {RETEST_RESULTS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Testador</label>
            <input className="input text-xs" placeholder="nome" value={tester} onChange={e => setTester(e.target.value)} />
          </div>
        </div>
        <textarea
          className="input w-full text-xs resize-none min-h-[60px]"
          placeholder="Observações do retest…"
          value={notes}
          onChange={e => setNotes(e.target.value)}
        />
        <button onClick={addRetest} className="btn-primary text-xs flex items-center gap-1.5">
          <RotateCcw size={12} /> Registrar retest
        </button>
      </div>
    </div>
  )
}

function CommentsTab({ comments, onUpdate }) {
  const [text, setText] = useState('')

  function addComment() {
    if (!text.trim()) return
    const comment = {
      id: Date.now().toString(),
      text: text.trim(),
      author: 'me',
      createdAt: new Date().toISOString(),
    }
    onUpdate([...comments, comment])
    setText('')
  }

  function removeComment(id) {
    onUpdate(comments.filter(c => c.id !== id))
  }

  function handleKey(e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      addComment()
    }
  }

  return (
    <div className="space-y-4">
      {/* Comment list */}
      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
        {comments.length === 0 && (
          <div className="text-xs text-slate-600 text-center py-6">Sem comentários ainda</div>
        )}
        {comments.map(c => (
          <div key={c.id} className="bg-cyber-panel/50 rounded-md p-3 group">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] text-slate-500 flex items-center gap-1">
                <Clock size={9} />
                {new Date(c.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
              </span>
              <button
                onClick={() => removeComment(c.id)}
                className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition-all"
              >
                <Trash2 size={10} />
              </button>
            </div>
            <p className="text-xs text-slate-300 whitespace-pre-wrap break-words">{c.text}</p>
          </div>
        ))}
      </div>

      {/* Add comment */}
      <div className="space-y-2">
        <textarea
          className="input w-full text-sm resize-none min-h-[80px]"
          placeholder="Adicionar comentário… (Ctrl+Enter para enviar)"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={handleKey}
        />
        <button
          onClick={addComment}
          disabled={!text.trim()}
          className="btn-primary text-xs flex items-center gap-1.5 disabled:opacity-50"
        >
          <Send size={12} /> Comentar
        </button>
      </div>
    </div>
  )
}

function FindingModal({ editing, setEditing, targets, onClose, onSave, allFindings = [] }) {
  const [activeTab, setActiveTab]   = useState('basic')
  const [showNistAll, setShowNistAll] = useState(false)
  const [triaging, setTriaging]     = useState(false)
  const [triageError, setTriageError] = useState('')
  const [ghLoading, setGhLoading]   = useState(false)
  const [ghResult, setGhResult]     = useState(null)  // { html_url, issue_number } | null
  const [ghError, setGhError]       = useState('')
  // Auto-triage
  const [autoSuggestion, setAutoSuggestion] = useState(null) // { severity, cwes, impact, remediation }
  const [autoTriaging, setAutoTriaging]     = useState(false)
  const autoTriageTimer                     = useRef(null)
  const lastTriagedDesc                     = useRef('')

  async function createGithubIssue() {
    setGhLoading(true)
    setGhError('')
    setGhResult(null)
    try {
      const body = [
        editing.description && `## Description\n${editing.description}`,
        editing.steps_to_reproduce && `## Steps to Reproduce\n${editing.steps_to_reproduce}`,
        editing.impact && `## Impact\n${editing.impact}`,
        editing.remediation && `## Recommendation\n${editing.remediation}`,
        editing.url && `**URL:** ${editing.url}`,
        editing.cvss && `**CVSS:** ${editing.cvss}`,
        (editing.cwes?.length) && `**CWE:** ${editing.cwes.join(', ')}`,
        (editing.cves?.length) && `**CVE:** ${editing.cves.join(', ')}`,
        '\n---\n*Created by PentestArsenal*',
      ].filter(Boolean).join('\n\n')
      const result = await api.createGithubIssue(editing.title, body, editing.severity)
      setGhResult(result)
    } catch (err) {
      setGhError(err.message || 'Erro ao criar issue no GitHub')
    } finally {
      setGhLoading(false)
    }
  }

  function upd(patch) {
    setEditing(prev => ({ ...prev, ...patch }))
  }

  // Auto-triage: debounced call when description reaches ≥40 chars
  function scheduleAutoTriage(title, description) {
    clearTimeout(autoTriageTimer.current)
    if (!title || !description || description.length < 40) return
    if (description === lastTriagedDesc.current) return
    autoTriageTimer.current = setTimeout(async () => {
      lastTriagedDesc.current = description
      setAutoTriaging(true)
      setAutoSuggestion(null)
      try {
        const result = await api.aiTriage(title, description, '', '')
        if (!result.parse_error && result.severity) {
          setAutoSuggestion({
            severity:    result.severity,
            cwes:        (result.cwe || []).filter(c => /^CWE-\d+$/i.test(c)),
            impact:      result.impact || '',
            remediation: result.remediation || '',
            vuln_type:   result.vuln_type || '',
          })
        }
      } catch { /* silent — triage is optional */ }
      finally { setAutoTriaging(false) }
    }, 1500)
  }

  function applyAutoSuggestion() {
    if (!autoSuggestion) return
    const patch = {}
    patch.severity = autoSuggestion.severity
    if (autoSuggestion.cwes.length && !editing.cwes?.length) patch.cwes = autoSuggestion.cwes
    if (autoSuggestion.impact && !editing.impact) patch.impact = autoSuggestion.impact
    if (autoSuggestion.remediation && !editing.remediation) patch.remediation = autoSuggestion.remediation
    upd(patch)
    setAutoSuggestion(null)
  }

  async function runTriage() {
    if (!editing.title) return
    setTriaging(true)
    setTriageError('')
    try {
      const result = await api.aiTriage(editing.title, editing.description, editing.url, editing.scope)
      if (result.parse_error) { setTriageError('AI não retornou JSON válido. Tente novamente.'); return }
      const patch = {}
      if (result.severity) patch.severity = result.severity
      if (result.cwe?.length) patch.cwes = result.cwe.filter(c => /^CWE-\d+$/i.test(c))
      if (result.cvss_estimate && !editing.cvss) patch.cvss = String(result.cvss_estimate)
      if (result.vuln_type && !editing.vulnType) {
        patch.vulnType = 'Custom'
        patch.vulnTypeCustom = result.vuln_type
      }
      if (result.impact && !editing.impact) patch.impact = result.impact
      if (result.remediation && !editing.remediation) patch.remediation = result.remediation
      upd(patch)
    } catch (err) {
      setTriageError(err.message?.includes('configurado') ? 'AI Assistant não configurado.' : (err.message || 'Erro'))
    } finally {
      setTriaging(false)
    }
  }

  const cves      = editing.cves      ?? []
  const cwes      = editing.cwes      ?? []
  const pocImages = editing.pocImages ?? []

  const comments = editing.comments ?? []
  const retests  = editing.retests  ?? []

  const tabs = [
    { id: 'basic',     label: 'Básico' },
    { id: 'technical', label: 'Técnico' },
    { id: 'evidence',  label: `Evidências${pocImages.length ? ` (${pocImages.length})` : ''}` },
    { id: 'notes',     label: 'Notas' },
    { id: 'retest',    label: `Retest${retests.length ? ` (${retests.length})` : ''}` },
    { id: 'comments',  label: `Comentários${comments.length ? ` (${comments.length})` : ''}` },
  ]

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 fade-in"
      onClick={onClose}
    >
      <div
        className="bg-cyber-card border border-cyber-border rounded-lg w-full max-w-3xl max-h-[94vh] flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-cyber-border shrink-0">
          <h3 className="font-semibold text-slate-100">
            {editing.id ? 'Editar finding' : 'Novo finding'}
          </h3>
          <div className="flex items-center gap-2">
            {!editing.id && (() => {
              const raw = localStorage.getItem('pa::template_pending')
              if (!raw) return null
              return (
                <button
                  onClick={() => {
                    try {
                      const tpl = JSON.parse(raw)
                      upd(tpl)
                      localStorage.removeItem('pa::template_pending')
                    } catch (_) {}
                  }}
                  className="btn-ghost text-xs flex items-center gap-1 text-cyber-accent border border-cyber-accent/30"
                >
                  <RefreshCw size={11} /> Carregar template
                </button>
              )
            })()}
            <button onClick={onClose} className="btn-ghost p-1"><X size={16} /></button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-cyber-border px-5 shrink-0">
          {tabs.map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={[
                'px-4 py-2.5 text-xs font-medium transition-colors border-b-2 -mb-px',
                activeTab === t.id
                  ? 'border-cyber-accent text-cyber-accent'
                  : 'border-transparent text-slate-500 hover:text-slate-300',
              ].join(' ')}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">

          {/* ── Tab: Básico ── */}
          {activeTab === 'basic' && (
            <div className="space-y-4">
              <div>
                <label className="label">Título *</label>
                <input
                  className="input"
                  value={editing.title}
                  onChange={e => upd({ title: e.target.value })}
                  placeholder="Ex.: Stored XSS no campo de comentário"
                  autoFocus
                />
                {(() => {
                  if (!editing.title || editing.title.length < 6) return null
                  const q = editing.title.toLowerCase()
                  const dupes = allFindings.filter(f =>
                    f.id !== editing.id &&
                    f.title.toLowerCase().includes(q.slice(0, 20)) ||
                    (f.id !== editing.id && q.includes(f.title.toLowerCase().slice(0, 20)) && f.title.length > 5)
                  ).slice(0, 3)
                  if (!dupes.length) return null
                  return (
                    <div className="mt-1 p-2 rounded border border-yellow-600/30 bg-yellow-600/5 text-[10px] text-yellow-400/80 space-y-0.5">
                      <div className="font-medium flex items-center gap-1"><AlertTriangle size={9} /> Possível duplicata:</div>
                      {dupes.map(d => (
                        <div key={d.id} className="truncate text-yellow-400/60">· {d.title}</div>
                      ))}
                    </div>
                  )
                })()}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Alvo</label>
                  <select className="input" value={editing.targetId} onChange={e => upd({ targetId: e.target.value })}>
                    <option value="">— Não vinculado —</option>
                    {targets.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Scope</label>
                  <select className="input" value={editing.scope} onChange={e => upd({ scope: e.target.value })}>
                    {SCOPES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="label mb-0">Severidade</label>
                    <button
                      type="button"
                      onClick={runTriage}
                      disabled={triaging || !editing.title}
                      title="Deixar a IA sugerir severidade, CWE e remediação com base no título e descrição"
                      className="flex items-center gap-1 text-[10px] text-cyber-accent hover:text-cyan-300 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {triaging ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                      {triaging ? 'Analisando…' : 'Sugerir com IA'}
                    </button>
                  </div>
                  <select className="input" value={editing.severity} onChange={e => upd({ severity: e.target.value })}>
                    {Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                  {triageError && <p className="text-[10px] text-red-400 mt-1">{triageError}</p>}
                </div>
                <div>
                  <label className="label">Status</label>
                  <select className="input" value={editing.status} onChange={e => upd({ status: e.target.value })}>
                    {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Tipo de vulnerabilidade</label>
                  <select
                    className="input"
                    value={editing.vulnType}
                    onChange={e => upd({ vulnType: e.target.value, vulnTypeCustom: e.target.value !== 'Custom' ? editing.vulnTypeCustom : '' })}
                  >
                    <option value="">— Selecione —</option>
                    {VULN_TYPES.map(v => <option key={v}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Ambiente</label>
                  <select className="input" value={editing.environment} onChange={e => upd({ environment: e.target.value })}>
                    <option value="">— Selecione —</option>
                    {ENVIRONMENTS.map(e => <option key={e.value} value={e.value}>{e.label}</option>)}
                  </select>
                </div>
              </div>

              {editing.vulnType === 'Custom' && (
                <div>
                  <label className="label">Tipo customizado</label>
                  <input
                    className="input"
                    value={editing.vulnTypeCustom}
                    onChange={e => upd({ vulnTypeCustom: e.target.value })}
                    placeholder="Descreva o tipo de vulnerabilidade"
                  />
                </div>
              )}

              <div>
                <label className="label">URL afetada</label>
                <input
                  className="input font-mono text-xs"
                  value={editing.url}
                  onChange={e => upd({ url: e.target.value })}
                  placeholder="https://app.example.com/path?param="
                />
              </div>

              <div>
                <label className="label">Componente afetado</label>
                <input
                  className="input"
                  value={editing.affectedComponent}
                  onChange={e => upd({ affectedComponent: e.target.value })}
                  placeholder="Ex.: Login API endpoint, AWS S3 bucket prod-backups"
                />
              </div>

              <div>
                <label className="label">Descrição</label>
                <textarea
                  className="input min-h-[90px]"
                  value={editing.description}
                  onChange={e => {
                    upd({ description: e.target.value })
                    scheduleAutoTriage(editing.title, e.target.value)
                  }}
                  placeholder="Descreva a vulnerabilidade encontrada..."
                />
                {/* Auto-triage suggestion banner */}
                {autoTriaging && (
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-block w-3 h-3 border-2 border-cyber-accent/40 border-t-cyber-accent rounded-full animate-spin" />
                    IA analisando…
                  </div>
                )}
                {autoSuggestion && !autoTriaging && (
                  <div className="mt-2 p-3 rounded-lg border border-cyber-accent/30 bg-cyber-accent/5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-cyber-accent flex items-center gap-1.5">
                        ✨ Sugestão IA
                      </span>
                      <button onClick={() => setAutoSuggestion(null)} className="text-slate-600 hover:text-slate-400 text-[10px]">✕</button>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="text-slate-400">Severidade:</span>
                      <span className={`font-bold ${
                        autoSuggestion.severity === 'critical' ? 'text-red-400' :
                        autoSuggestion.severity === 'high' ? 'text-orange-400' :
                        autoSuggestion.severity === 'medium' ? 'text-yellow-400' :
                        'text-blue-400'
                      }`}>{autoSuggestion.severity}</span>
                      {autoSuggestion.cwes.length > 0 && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-400">CWE:</span>
                          <span className="text-slate-300">{autoSuggestion.cwes.join(', ')}</span>
                        </>
                      )}
                    </div>
                    {autoSuggestion.vuln_type && (
                      <div className="text-[11px] text-slate-500">Tipo: <span className="text-slate-300">{autoSuggestion.vuln_type}</span></div>
                    )}
                    <button
                      onClick={applyAutoSuggestion}
                      className="w-full text-[11px] py-1.5 rounded bg-cyber-accent/20 text-cyber-accent hover:bg-cyber-accent/30 transition-colors font-medium"
                    >
                      Aplicar sugestão
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="label">Impacto</label>
                <textarea
                  className="input min-h-[70px]"
                  value={editing.impact}
                  onChange={e => upd({ impact: e.target.value })}
                  placeholder="Qual o impacto de negócio / técnico desta vulnerabilidade?"
                />
              </div>

              <div>
                <label className="label">Labels / Tags</label>
                <LabelInput value={editing.labels ?? []} onChange={v => upd({ labels: v })} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label flex items-center gap-1">SLA / Prazo de correção <span className="text-slate-600 font-normal">(opcional)</span></label>
                  <input
                    type="date"
                    className="input"
                    value={editing.dueDate || ''}
                    onChange={e => upd({ dueDate: e.target.value })}
                  />
                  {editing.dueDate && (() => {
                    const s = getSlaStatus(editing.dueDate)
                    return s !== 'none' ? (
                      <span className={`inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded border ${SLA_META[s].cls}`}>{SLA_META[s].label}</span>
                    ) : null
                  })()}
                </div>
                <div>
                  <label className="label">Likelihood (1-5) <span className="text-slate-600 font-normal">— para Risk Matrix</span></label>
                  <select className="input" value={editing.likelihood || ''} onChange={e => upd({ likelihood: e.target.value })}>
                    <option value="">— Não definido —</option>
                    {[1,2,3,4,5].map(n => <option key={n} value={n}>{n} — {LIKELIHOOD_LABELS[n]}</option>)}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* ── Tab: Técnico ── */}
          {activeTab === 'technical' && (
            <div className="space-y-4">
              <div>
                <label className="label">CVSS Vector</label>
                <input
                  className="input font-mono text-xs"
                  value={editing.cvss}
                  onChange={e => upd({ cvss: e.target.value })}
                  placeholder="CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H"
                />
              </div>

              <div>
                <label className="label flex items-center gap-1.5">
                  <Tag size={11} className="text-cyber-accent" />
                  CVEs
                  <span className="text-slate-600 normal-case tracking-normal font-normal">
                    — pressione Enter ou vírgula para adicionar
                  </span>
                </label>
                <CVETagInput
                  value={cves}
                  onChange={v => upd({ cves: v })}
                />
                {cves.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowNistAll(v => !v)}
                    className="mt-2 text-xs text-cyber-accent/70 hover:text-cyber-accent flex items-center gap-1"
                  >
                    {showNistAll ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    {showNistAll ? 'Ocultar dados NIST' : `Buscar dados NIST para ${cves.length} CVE${cves.length > 1 ? 's' : ''}`}
                  </button>
                )}
                {showNistAll && cves.length > 0 && (
                  <div className="mt-3 space-y-3">
                    {cves.map(id => (
                      <NistCard key={id} cveId={id} />
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="label flex items-center gap-1.5">
                  <Tag size={11} className="text-cyber-accent2" />
                  CWEs
                  <span className="text-slate-600 normal-case tracking-normal font-normal">
                    — pressione Enter ou vírgula para adicionar
                  </span>
                </label>
                <CWETagInput
                  value={cwes}
                  onChange={v => upd({ cwes: v })}
                />
              </div>

              <div>
                <label className="label">Passos para reproduzir</label>
                <textarea
                  className="input min-h-[110px] font-mono text-xs"
                  value={editing.reproSteps}
                  onChange={e => upd({ reproSteps: e.target.value })}
                  placeholder={'1. Acesse...\n2. Envie payload...\n3. Observe a resposta...'}
                />
              </div>

              <div>
                <label className="label">Remediação sugerida</label>
                <textarea
                  className="input min-h-[70px]"
                  value={editing.remediation}
                  onChange={e => upd({ remediation: e.target.value })}
                  placeholder="Descreva a correção recomendada..."
                />
              </div>

              <div>
                <label className="label">Referências</label>
                <textarea
                  className="input min-h-[60px] font-mono text-xs"
                  value={editing.references}
                  onChange={e => upd({ references: e.target.value })}
                  placeholder="OWASP Top 10, PortSwigger, CVE-YYYY-NNNN, RFC..."
                />
              </div>

              <div>
                <label className="label">Compliance / OWASP Top 10 2021</label>
                <div className="flex flex-wrap gap-1.5">
                  {OWASP_TOP10.map(o => {
                    const selected = (editing.compliance ?? []).includes(o.id)
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => {
                          const cur = editing.compliance ?? []
                          upd({ compliance: selected ? cur.filter(x => x !== o.id) : [...cur, o.id] })
                        }}
                        className={`text-[10px] px-2 py-1 rounded border transition-colors ${selected ? 'border-cyber-accent/50 bg-cyber-accent/10 text-cyber-accent' : 'border-cyber-border text-slate-500 hover:text-slate-300'}`}
                      >
                        {o.id}
                      </button>
                    )
                  })}
                </div>
                {(editing.compliance ?? []).length > 0 && (
                  <div className="mt-1 text-[10px] text-slate-600">
                    {(editing.compliance ?? []).map(id => OWASP_TOP10.find(o => o.id === id)?.label).filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Tab: Evidências ── */}
          {activeTab === 'evidence' && (
            <div className="space-y-4">
              <div>
                <label className="label flex items-center gap-1.5">
                  <Image size={11} className="text-cyber-accent" />
                  Imagens / Screenshots (POC)
                </label>
                <p className="text-xs text-slate-500 mb-2">
                  As imagens são armazenadas como base64 no localStorage. Máx. {MAX_IMAGES} imagens, 5MB cada.
                </p>
                <PocImageUpload
                  images={pocImages}
                  onChange={v => upd({ pocImages: v })}
                />
              </div>

              {pocImages.length > 0 && (
                <OcrSection
                  pocImages={pocImages}
                  onInsertText={text =>
                    upd({ notes: (editing.notes || '') + '\n\n**OCR extraído:**\n' + text })
                  }
                />
              )}
            </div>
          )}

          {/* ── Tab: Notas ── */}
          {activeTab === 'notes' && (
            <div className="space-y-4">
              <div>
                <label className="label flex items-center gap-1.5">
                  <Lock size={11} className="text-yellow-500" />
                  Notas privadas
                  <span className="text-slate-600 normal-case tracking-normal font-normal">
                    — não exportadas por padrão
                  </span>
                </label>
                <div className="flex items-start gap-2 bg-yellow-900/10 border border-yellow-700/20 rounded-md px-3 py-2 mb-2">
                  <Lock size={12} className="text-yellow-500 mt-0.5 shrink-0" />
                  <p className="text-xs text-yellow-400/80">
                    Notas privadas do testador — credenciais temporárias, observações internas, links de referência. Não incluídas nos relatórios exportados por padrão.
                  </p>
                </div>
                <textarea
                  className="input min-h-[200px] font-mono text-xs"
                  value={editing.notes}
                  onChange={e => upd({ notes: e.target.value })}
                  placeholder="Notas internas, tokens temporários, links de ferramentas usadas, observações..."
                />
              </div>
            </div>
          )}

          {/* ── Tab: Retest ── */}
          {activeTab === 'retest' && (
            <RetestTab retests={retests} onUpdate={r => upd({ retests: r })} />
          )}

          {/* ── Tab: Comentários ── */}
          {activeTab === 'comments' && (
            <CommentsTab comments={comments} onUpdate={c => upd({ comments: c })} />
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-cyber-border shrink-0 bg-cyber-card space-y-2">
          {ghResult && (
            <div className="text-xs text-green-400 flex items-center gap-1">
              Issue criada:
              <a href={ghResult.html_url} target="_blank" rel="noopener noreferrer"
                className="underline hover:text-green-300">
                #{ghResult.issue_number}
              </a>
            </div>
          )}
          {ghError && <div className="text-xs text-red-400">{ghError}</div>}
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-600">
              {editing.id && editing.updatedAt && `Atualizado ${formatDate(editing.updatedAt)}`}
            </div>
            <div className="flex gap-2">
              {editing.id && (
                <button
                  onClick={createGithubIssue}
                  disabled={ghLoading}
                  title="Criar GitHub Issue para este finding"
                  className="btn-ghost text-xs flex items-center gap-1 disabled:opacity-60"
                >
                  {ghLoading
                    ? <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    : <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"/></svg>
                  }
                  GitHub Issue
                </button>
              )}
              <button onClick={onClose} className="btn-secondary">Cancelar</button>
              <button onClick={onSave}  className="btn-primary">
                {editing.id ? 'Salvar alterações' : 'Criar finding'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
