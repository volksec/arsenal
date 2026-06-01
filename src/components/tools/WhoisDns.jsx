import { useState } from 'react'
import { Search, Loader2, Copy, Check, Globe, Server } from 'lucide-react'
import { api } from '../../lib/api.js'

const DNS_TYPES = ['A', 'AAAA', 'MX', 'NS', 'TXT', 'CNAME', 'SOA', 'PTR']

async function dohLookup(name, type) {
  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`
  const res = await fetch(url, { headers: { Accept: 'application/dns-json' } })
  if (!res.ok) throw new Error(`DNS query failed: HTTP ${res.status}`)
  return res.json()
}

function CopyBtn({ text }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
      className="btn-ghost p-1 text-xs opacity-60 hover:opacity-100"
    >
      {copied ? <Check size={10} className="text-green-400" /> : <Copy size={10} />}
    </button>
  )
}

function DnsRecordRow({ answer }) {
  const data = answer.data ?? ''
  return (
    <tr className="border-b border-cyber-border last:border-0 text-xs">
      <td className="px-3 py-1.5 text-slate-500 font-mono truncate max-w-[200px]">{answer.name}</td>
      <td className="px-3 py-1.5 text-cyber-accent font-mono">{answer.type}</td>
      <td className="px-3 py-1.5 text-slate-400 font-mono">{answer.TTL}s</td>
      <td className="px-3 py-1.5 text-slate-200 font-mono break-all">
        <div className="flex items-center gap-1">
          <span className="flex-1">{data}</span>
          {data && <CopyBtn text={data} />}
        </div>
      </td>
    </tr>
  )
}

function DnsPanel() {
  const [target, setTarget] = useState('')
  const [selectedTypes, setSelectedTypes] = useState(['A', 'AAAA', 'MX', 'NS', 'TXT'])
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState(null)
  const [error, setError] = useState('')

  function toggleType(t) {
    setSelectedTypes(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t])
  }

  async function lookup() {
    const q = target.trim()
    if (!q) return
    setLoading(true); setError(''); setResults(null)
    try {
      const all = {}
      await Promise.all(selectedTypes.map(async t => {
        try {
          const data = await dohLookup(q, t)
          all[t] = data
        } catch (_) {
          all[t] = { Status: -1, Answer: [] }
        }
      }))
      setResults(all)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const RCODE = { 0: 'NOERROR', 1: 'FORMERR', 2: 'SERVFAIL', 3: 'NXDOMAIN', 5: 'REFUSED' }

  const allAnswers = results
    ? selectedTypes.flatMap(t => (results[t]?.Answer ?? []).map(a => ({ ...a, type: DNS_TYPE_NAME[a.type] ?? String(a.type) })))
    : []

  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap items-center">
        <div className="relative flex-1 min-w-48">
          <input
            className="input w-full font-mono text-sm"
            placeholder="domain.com or 1.2.3.4"
            value={target}
            onChange={e => setTarget(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && lookup()}
          />
        </div>
        <button onClick={lookup} disabled={loading || !target.trim()} className="btn-primary flex items-center gap-1.5 disabled:opacity-50">
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
          {loading ? 'Consultando…' : 'Consultar DNS'}
        </button>
      </div>

      {/* Type selector */}
      <div className="flex gap-1.5 flex-wrap">
        {DNS_TYPES.map(t => (
          <button
            key={t}
            onClick={() => toggleType(t)}
            className={`text-xs px-2 py-0.5 rounded border transition-colors font-mono ${selectedTypes.includes(t) ? 'border-cyber-accent/50 text-cyber-accent bg-cyber-accent/10' : 'border-cyber-border text-slate-500 hover:text-slate-300'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && <div className="card p-3 border-red-500/30 bg-red-500/5 text-red-400 text-sm">{error}</div>}

      {results && (
        <div className="card overflow-hidden">
          {allAnswers.length === 0 ? (
            <div className="p-4 text-sm text-slate-500 text-center">Nenhum registro encontrado</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wider text-slate-600 border-b border-cyber-border bg-cyber-panel/50">
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">TTL</th>
                  <th className="px-3 py-2">Data</th>
                </tr>
              </thead>
              <tbody>
                {allAnswers.map((a, i) => <DnsRecordRow key={i} answer={a} />)}
              </tbody>
            </table>
          )}
          {/* Status summary */}
          <div className="px-3 py-2 border-t border-cyber-border bg-cyber-panel/30 flex flex-wrap gap-3">
            {selectedTypes.map(t => {
              const r = results[t]
              const code = r?.Status ?? -1
              const count = r?.Answer?.length ?? 0
              return (
                <span key={t} className="text-[10px] font-mono">
                  <span className="text-slate-600">{t}: </span>
                  <span className={code === 0 ? 'text-green-400' : code === 3 ? 'text-slate-600' : 'text-red-400'}>
                    {code === 0 ? `${count} records` : (RCODE[code] ?? `RCODE ${code}`)}
                  </span>
                </span>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// DNS type numbers -> names
const DNS_TYPE_NAME = { 1:'A', 2:'NS', 5:'CNAME', 6:'SOA', 12:'PTR', 15:'MX', 16:'TXT', 28:'AAAA', 33:'SRV', 257:'CAA' }

function WhoisPanel() {
  const [target, setTarget] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [showIana, setShowIana] = useState(false)
  const [copied, setCopied] = useState(false)

  async function lookup() {
    const q = target.trim()
    if (!q) return
    setLoading(true); setError(''); setResult(null)
    try {
      const data = await api.whoisLookup(q)
      setResult(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function copy() {
    navigator.clipboard.writeText(result?.raw || '').catch(() => {})
    setCopied(true); setTimeout(() => setCopied(false), 1500)
  }

  // Parse key:value lines for structured display
  function parseFields(raw) {
    const fields = []
    const seen = new Set()
    const INTERESTING = ['domain name','registrar','creation date','updated date','registry expiry date','expiry date','name server','registrant','status','dnssec','registrar iana id','registrar whois server','registrar url']
    for (const line of (raw || '').split('\n')) {
      const idx = line.indexOf(':')
      if (idx < 1) continue
      const key = line.slice(0, idx).trim().toLowerCase()
      const val = line.slice(idx + 1).trim()
      if (!val) continue
      if (INTERESTING.some(k => key.includes(k)) && !seen.has(key + val)) {
        seen.add(key + val)
        fields.push({ key: line.slice(0, idx).trim(), val })
      }
    }
    return fields
  }

  const fields = result ? parseFields(result.raw) : []

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input
          className="input flex-1 font-mono text-sm"
          placeholder="domain.com or IP address"
          value={target}
          onChange={e => setTarget(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && lookup()}
        />
        <button onClick={lookup} disabled={loading || !target.trim()} className="btn-primary flex items-center gap-1.5 disabled:opacity-50">
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
          {loading ? 'Consultando…' : 'WHOIS'}
        </button>
      </div>

      {error && <div className="card p-3 border-red-500/30 bg-red-500/5 text-red-400 text-sm">{error}</div>}

      {result && (
        <div className="space-y-3">
          {/* Server badge */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Server:</span>
            <span className="font-mono text-xs text-cyan-400">{result.server}</span>
          </div>

          {/* Structured fields */}
          {fields.length > 0 && (
            <div className="card p-3 space-y-1">
              {fields.map((f, i) => (
                <div key={i} className="flex gap-2 text-xs">
                  <span className="text-slate-500 shrink-0 w-48 truncate">{f.key}:</span>
                  <span className="text-slate-200 font-mono break-all flex-1">{f.val}</span>
                  <CopyBtn text={f.val} />
                </div>
              ))}
            </div>
          )}

          {/* Raw output */}
          <div className="card p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Raw WHOIS</span>
              <button onClick={copy} className="btn-ghost text-xs flex items-center gap-1 py-1 px-2">
                {copied ? <Check size={10} className="text-green-400" /> : <Copy size={10} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <pre className="code-block text-[11px] max-h-80 overflow-auto whitespace-pre-wrap break-words">
              {result.raw}
            </pre>
          </div>

          {/* IANA raw */}
          {result.iana_raw && (
            <div>
              <button onClick={() => setShowIana(o => !o)} className="text-xs text-slate-600 hover:text-slate-400 transition-colors">
                {showIana ? '▾' : '▸'} IANA response
              </button>
              {showIana && (
                <pre className="code-block text-[11px] max-h-48 overflow-auto whitespace-pre-wrap break-words mt-1">
                  {result.iana_raw}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function WhoisDns() {
  const [tab, setTab] = useState('dns')

  return (
    <div className="space-y-4">
      <div className="flex gap-1">
        {[
          { id: 'dns',   label: 'DNS Lookup',   icon: Globe },
          { id: 'whois', label: 'WHOIS',         icon: Server },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${tab === t.id ? 'bg-cyber-accent text-cyber-bg' : 'text-slate-400 hover:bg-cyber-panel'}`}
          >
            <t.icon size={12} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'dns'   && <DnsPanel />}
      {tab === 'whois' && <WhoisPanel />}
    </div>
  )
}
