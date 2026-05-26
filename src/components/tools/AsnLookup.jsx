import { useState } from 'react'
import { Search, Loader2, Globe, Shield, MapPin, Server } from 'lucide-react'
import { api } from '../../lib/api.js'

function Row({ label, value, mono }) {
  if (!value) return null
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 border-b border-cyber-border/30 last:border-0">
      <span className="text-xs text-slate-500 shrink-0 w-28">{label}</span>
      <span className={`text-xs text-right break-all ${mono ? 'font-mono text-cyber-accent' : 'text-slate-300'}`}>{value}</span>
    </div>
  )
}

export default function AsnLookup() {
  const [target, setTarget] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  async function lookup() {
    const t = target.trim()
    if (!t) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await api.asnLookup(t)
      setResult(data)
    } catch (err) {
      setError(err.message || 'Lookup failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4 max-w-2xl">
      {/* Input */}
      <div className="card p-4">
        <p className="text-xs text-slate-500 mb-3">
          Lookup ASN information for an IP address, domain, or ASN number (e.g. AS15169).
          Returns org, country, city, and announced CIDR prefixes.
        </p>
        <div className="flex gap-2">
          <input
            className="input flex-1 font-mono text-sm"
            placeholder="8.8.8.8 or example.com or AS15169"
            value={target}
            onChange={e => setTarget(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && lookup()}
          />
          <button
            onClick={lookup}
            disabled={loading || !target.trim()}
            className="btn-primary flex items-center gap-1.5 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Lookup
          </button>
        </div>
        {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
      </div>

      {/* Results */}
      {result && (
        <div className="card p-4 space-y-4">
          {/* IP / Target summary */}
          <div className="flex items-center gap-3 pb-3 border-b border-cyber-border">
            <Globe className="w-5 h-5 text-cyber-accent shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-100">{result.target}</div>
              {result.ip && result.ip !== result.target && (
                <div className="text-xs text-slate-500 font-mono">{result.ip}</div>
              )}
            </div>
            {result.asn && (
              <span className="ml-auto px-2 py-0.5 rounded border border-cyber-accent/30 bg-cyber-accent/10 text-cyber-accent text-xs font-mono font-bold">
                {result.asn}
              </span>
            )}
          </div>

          {/* Details */}
          <div className="space-y-0.5">
            <Row label="Organization" value={result.org} />
            <Row label="Country" value={result.country} />
            <Row label="City" value={result.city} />
            {result.rdap && (
              <>
                <Row label="RDAP Handle" value={result.rdap.handle} mono />
                <Row label="RDAP Name" value={result.rdap.name} />
                <Row label="RDAP Type" value={result.rdap.type} />
              </>
            )}
          </div>

          {/* CIDR Prefixes */}
          {result.prefixes && result.prefixes.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Server className="w-3.5 h-3.5 text-slate-500" />
                <span className="text-xs font-semibold text-slate-400">
                  Announced Prefixes ({result.prefixes.length})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {result.prefixes.map((prefix, i) => (
                  <span key={i} className="px-2 py-0.5 rounded border border-cyber-border bg-cyber-bg text-xs font-mono text-slate-300">
                    {prefix}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* No prefixes info */}
          {result.prefixes && result.prefixes.length === 0 && result.asn && (
            <p className="text-xs text-slate-600 italic">No IPv4 prefixes found via bgpview.io</p>
          )}
        </div>
      )}
    </div>
  )
}
