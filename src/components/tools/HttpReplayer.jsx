import { useState } from 'react'
import { Send, Loader2, Copy, Check, RefreshCw, ChevronDown, ChevronRight } from 'lucide-react'
import { api } from '../../lib/api.js'

const EXAMPLES = [
  {
    label: 'GET request',
    value: 'GET /api/v1/users HTTP/1.1\nHost: example.com\nAuthorization: Bearer eyJ...\nUser-Agent: Mozilla/5.0',
  },
  {
    label: 'POST JSON',
    value: 'POST /api/login HTTP/1.1\nHost: example.com\nContent-Type: application/json\n\n{"username":"admin","password":"test123"}',
  },
  {
    label: 'IDOR probe',
    value: 'GET /api/v1/users/1 HTTP/1.1\nHost: example.com\nAuthorization: Bearer eyJvdGhlcl91c2VyLi4u',
  },
]

const STATUS_COLORS = {
  2: 'text-green-400',
  3: 'text-yellow-400',
  4: 'text-orange-400',
  5: 'text-red-400',
}

function HeadersTable({ headers }) {
  const [open, setOpen] = useState(false)
  const entries = Object.entries(headers || {})
  return (
    <div>
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors mb-1"
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        Response Headers ({entries.length})
      </button>
      {open && (
        <div className="font-mono text-xs space-y-0.5 bg-cyber-panel/50 rounded p-2">
          {entries.map(([k, v]) => (
            <div key={k} className="flex gap-2">
              <span className="text-cyan-400 shrink-0">{k}:</span>
              <span className="text-slate-300 break-all">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function HttpReplayer() {
  const [raw, setRaw] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [followRedirects, setFollowRedirects] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function replay() {
    if (!raw.trim()) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await api.httpReplay(raw, baseUrl, followRedirects)
      setResult(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function copyBody() {
    navigator.clipboard.writeText(result?.body || '').catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const statusClass = result ? (STATUS_COLORS[Math.floor(result.status / 100)] || 'text-slate-300') : ''

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-3">
        {/* Quick examples */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-slate-500">Exemplos:</span>
          {EXAMPLES.map(ex => (
            <button
              key={ex.label}
              onClick={() => setRaw(ex.value)}
              className="text-xs px-2 py-0.5 rounded border border-cyber-border text-slate-400 hover:text-cyber-accent hover:border-cyber-accent/40 transition-colors"
            >
              {ex.label}
            </button>
          ))}
        </div>

        {/* Raw request input */}
        <div>
          <label className="text-xs text-slate-400 block mb-1">Raw HTTP Request</label>
          <textarea
            className="input w-full font-mono text-xs resize-none min-h-[180px]"
            placeholder={'GET /api/v1/users/1 HTTP/1.1\nHost: target.com\nAuthorization: Bearer eyJ...\nContent-Type: application/json\n\n{"key": "value"}'}
            value={raw}
            onChange={e => setRaw(e.target.value)}
            spellCheck={false}
          />
        </div>

        {/* Options */}
        <div className="flex items-end gap-3 flex-wrap">
          <div className="flex-1 min-w-48">
            <label className="text-xs text-slate-400 block mb-1">Base URL (se path relativo)</label>
            <input
              className="input w-full font-mono text-sm"
              placeholder="https://api.target.com"
              value={baseUrl}
              onChange={e => setBaseUrl(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer pb-2">
            <input
              type="checkbox"
              className="accent-cyber-accent"
              checked={followRedirects}
              onChange={e => setFollowRedirects(e.target.checked)}
            />
            Seguir redirects
          </label>
          <button
            onClick={replay}
            disabled={loading || !raw.trim()}
            className="btn-primary flex items-center gap-2 disabled:opacity-50 pb-2"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            {loading ? 'Enviando…' : 'Enviar Request'}
          </button>
        </div>
      </div>

      {error && (
        <div className="card p-3 border-red-500/30 bg-red-500/5 text-red-400 text-sm">{error}</div>
      )}

      {result && (
        <div className="space-y-3">
          {/* Status line */}
          <div className="card p-3 flex items-center gap-4 flex-wrap">
            <span className={`text-2xl font-bold font-mono ${statusClass}`}>{result.status}</span>
            <span className="text-slate-400 text-sm">{result.reason}</span>
            <span className="text-xs text-slate-500">{result.elapsed_ms}ms</span>
            <span className="text-xs text-slate-600 font-mono truncate max-w-xs">{result.url}</span>
            <button onClick={() => { setRaw(''); setResult(null) }} className="ml-auto btn-ghost text-xs flex items-center gap-1">
              <RefreshCw size={11} /> Limpar
            </button>
          </div>

          {/* Response headers */}
          <div className="card p-3">
            <HeadersTable headers={result.headers} />
          </div>

          {/* Response body */}
          <div className="card p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Response Body ({result.body?.length ?? 0} chars)</span>
              <button onClick={copyBody} className="btn-ghost text-xs py-1 px-2 flex items-center gap-1">
                {copied ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <pre className="code-block text-xs overflow-auto max-h-96 whitespace-pre-wrap break-all">
              {result.body || '(corpo vazio)'}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}
