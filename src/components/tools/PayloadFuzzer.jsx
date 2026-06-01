import { useState, useRef } from 'react'
import { Zap, Loader2, StopCircle, Copy, Check, AlertTriangle } from 'lucide-react'
import { api } from '../../lib/api.js'

const EXAMPLES = [
  {
    label: "SQLi",
    url: "GET /api/users?id={{fuzz}} HTTP/1.1\nHost: target.com\nAuthorization: Bearer TOKEN",
    payloads: "1\n1'\n1 OR 1=1\n1; DROP TABLE users--\n1 AND SLEEP(2)\n1 UNION SELECT 1,2,3--",
  },
  {
    label: "XSS",
    url: "GET /search?q={{fuzz}} HTTP/1.1\nHost: target.com",
    payloads: "<script>alert(1)</script>\n<img src=x onerror=alert(1)>\n\"><svg onload=alert(1)>\n'><script>alert(1)</script>\njavascript:alert(1)",
  },
  {
    label: "Path Traversal",
    url: "GET /api/files?path={{fuzz}} HTTP/1.1\nHost: target.com",
    payloads: "../etc/passwd\n../../etc/passwd\n..%2F..%2Fetc%2Fpasswd\n%2e%2e%2fetc%2fpasswd\n....//....//etc/passwd",
  },
]

const STATUS_CLS = (s) => {
  if (!s) return 'text-slate-500'
  if (s >= 500) return 'text-red-400'
  if (s >= 400) return 'text-orange-400'
  if (s >= 300) return 'text-yellow-400'
  return 'text-green-400'
}

export default function PayloadFuzzer() {
  const [rawTemplate, setRawTemplate] = useState('')
  const [payloadText, setPayloadText] = useState('')
  const [baseUrl, setBaseUrl]         = useState('')
  const [concurrency, setConcurrency] = useState(1)
  const [running, setRunning]         = useState(false)
  const [results, setResults]         = useState([])
  const [progress, setProgress]       = useState({ done: 0, total: 0 })
  const stopRef = useRef(false)
  const [copied, setCopied]           = useState(false)

  const payloads = payloadText.split('\n').map(p => p.trim()).filter(Boolean)

  function applyExample(ex) {
    setRawTemplate(ex.url)
    setPayloadText(ex.payloads)
  }

  async function run() {
    if (!rawTemplate.includes('{{fuzz}}')) {
      alert('O template deve conter {{fuzz}} onde o payload será injetado.')
      return
    }
    if (payloads.length === 0) return

    stopRef.current = false
    setRunning(true)
    setResults([])
    setProgress({ done: 0, total: payloads.length })

    const out = []

    // Get baseline with first payload
    let baselineStatus = null
    let baselineLen = null

    async function sendOne(payload, idx) {
      if (stopRef.current) return
      const filled = rawTemplate.replace(/\{\{fuzz\}\}/g, payload)
      const start = Date.now()
      try {
        const data = await api.httpReplay(filled, baseUrl, false, 10)
        const elapsed = Date.now() - start
        const result = {
          idx,
          payload,
          status: data.status,
          length: data.body?.length ?? 0,
          elapsed,
          diff: false,
          body_preview: (data.body || '').slice(0, 200),
        }
        if (baselineStatus === null) {
          baselineStatus = data.status
          baselineLen = result.length
        }
        result.diff = result.status !== baselineStatus || Math.abs(result.length - baselineLen) > 50
        out.push(result)
      } catch (e) {
        out.push({ idx, payload, status: null, length: 0, elapsed: Date.now() - start, error: e.message, diff: false })
      }
      setProgress(p => ({ ...p, done: p.done + 1 }))
      setResults([...out].sort((a, b) => a.idx - b.idx))
    }

    // Run with limited concurrency
    const chunks = []
    for (let i = 0; i < payloads.length; i += concurrency) {
      chunks.push(payloads.slice(i, i + concurrency).map((p, j) => [p, i + j]))
    }

    for (const chunk of chunks) {
      if (stopRef.current) break
      await Promise.all(chunk.map(([p, i]) => sendOne(p, i)))
    }

    setRunning(false)
  }

  function stop() { stopRef.current = true; setRunning(false) }

  function exportCsv() {
    const rows = [['#','Payload','Status','Length','Time(ms)','Diff']]
    results.forEach(r => rows.push([r.idx+1, r.payload, r.status||'ERR', r.length, r.elapsed, r.diff ? 'YES' : '']))
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = 'fuzz-results.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  const diffCount = results.filter(r => r.diff).length

  return (
    <div className="space-y-4">
      {/* Examples */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-slate-500">Exemplos:</span>
        {EXAMPLES.map(ex => (
          <button key={ex.label} onClick={() => applyExample(ex)}
            className="text-xs px-2 py-0.5 rounded border border-cyber-border text-slate-400 hover:text-cyber-accent hover:border-cyber-accent/40 transition-colors">
            {ex.label}
          </button>
        ))}
      </div>

      <div className="card p-4 space-y-3">
        {/* Request template */}
        <div>
          <label className="text-xs text-slate-400 block mb-1">
            Raw HTTP Request — use <code className="text-cyber-accent bg-cyber-panel px-1 rounded text-[10px]">{'{{fuzz}}'}</code> onde injetar
          </label>
          <textarea
            className="input w-full font-mono text-xs resize-none min-h-[120px]"
            placeholder={'GET /api/search?q={{fuzz}} HTTP/1.1\nHost: target.com\nAuthorization: Bearer eyJ...'}
            value={rawTemplate}
            onChange={e => setRawTemplate(e.target.value)}
            spellCheck={false}
          />
        </div>

        {/* Payloads */}
        <div>
          <label className="text-xs text-slate-400 block mb-1">Payloads (um por linha — {payloads.length} carregados)</label>
          <textarea
            className="input w-full font-mono text-xs resize-none min-h-[100px]"
            placeholder={"' OR 1=1--\n<script>alert(1)</script>\n../etc/passwd"}
            value={payloadText}
            onChange={e => setPayloadText(e.target.value)}
            spellCheck={false}
          />
        </div>

        {/* Options */}
        <div className="flex items-end gap-3 flex-wrap">
          <div className="flex-1 min-w-40">
            <label className="text-xs text-slate-400 block mb-1">Base URL (se path relativo)</label>
            <input className="input w-full font-mono text-sm" placeholder="https://api.target.com" value={baseUrl} onChange={e => setBaseUrl(e.target.value)} />
          </div>
          <div className="w-32">
            <label className="text-xs text-slate-400 block mb-1">Concorrência</label>
            <select className="input" value={concurrency} onChange={e => setConcurrency(Number(e.target.value))}>
              {[1,2,3,5].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          {running ? (
            <button onClick={stop} className="btn-secondary flex items-center gap-2 text-red-400 border-red-500/30">
              <StopCircle size={15} /> Parar
            </button>
          ) : (
            <button
              onClick={run}
              disabled={!rawTemplate.includes('{{fuzz}}') || payloads.length === 0}
              className="btn-primary flex items-center gap-2 disabled:opacity-50"
            >
              <Zap size={15} /> Fuzz ({payloads.length})
            </button>
          )}
        </div>
      </div>

      {/* Progress */}
      {(running || progress.total > 0) && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{progress.done}/{progress.total} requisições</span>
            {diffCount > 0 && <span className="text-yellow-400 font-medium">⚠ {diffCount} resposta{diffCount !== 1 ? 's' : ''} diferente{diffCount !== 1 ? 's' : ''}</span>}
          </div>
          <div className="h-1.5 bg-cyber-panel rounded-full overflow-hidden">
            <div className="h-full bg-cyber-accent transition-all" style={{ width: `${progress.total ? (progress.done/progress.total)*100 : 0}%` }} />
          </div>
        </div>
      )}

      {/* Results */}
      {results.length > 0 && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2 border-b border-cyber-border bg-cyber-panel/30">
            <span className="text-xs text-slate-400">{results.length} resultados</span>
            <button onClick={exportCsv} className="btn-ghost text-xs flex items-center gap-1 py-1 px-2">
              <Copy size={11} /> Export CSV
            </button>
          </div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-cyber-panel/90">
                <tr className="text-left text-[10px] uppercase tracking-wider text-slate-600 border-b border-cyber-border">
                  <th className="px-3 py-2 w-8">#</th>
                  <th className="px-3 py-2">Payload</th>
                  <th className="px-3 py-2 w-16">Status</th>
                  <th className="px-3 py-2 w-16">Length</th>
                  <th className="px-3 py-2 w-16">Time</th>
                  <th className="px-3 py-2 w-12">Diff</th>
                </tr>
              </thead>
              <tbody>
                {results.map(r => (
                  <tr
                    key={r.idx}
                    className={`border-b border-cyber-border last:border-0 ${r.diff ? 'bg-yellow-500/5' : 'hover:bg-cyber-panel/20'}`}
                    title={r.body_preview}
                  >
                    <td className="px-3 py-1.5 text-slate-600">{r.idx + 1}</td>
                    <td className="px-3 py-1.5 font-mono text-slate-300 max-w-[200px] truncate">{r.payload}</td>
                    <td className={`px-3 py-1.5 font-mono font-bold ${STATUS_CLS(r.status)}`}>{r.status ?? '—'}</td>
                    <td className="px-3 py-1.5 text-slate-400 font-mono">{r.length}</td>
                    <td className="px-3 py-1.5 text-slate-500 font-mono">{r.elapsed}ms</td>
                    <td className="px-3 py-1.5">
                      {r.diff && <AlertTriangle size={11} className="text-yellow-400" />}
                      {r.error && <span className="text-red-400 text-[10px]" title={r.error}>ERR</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
