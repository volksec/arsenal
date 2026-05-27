import { useState } from 'react'
import { Loader2, Search, ChevronDown, ChevronRight, Copy, Check } from 'lucide-react'
import { api } from '../../lib/api.js'

function TypeNode({ type, depth = 0 }) {
  const [open, setOpen] = useState(depth < 2)
  const fields = type.fields || []
  if (!fields.length) return null
  return (
    <div className={depth > 0 ? 'ml-4 border-l border-cyber-border/30 pl-3' : ''}>
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1 text-xs text-slate-300 hover:text-cyber-accent transition-colors py-0.5"
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span className="font-semibold text-purple-300">{type.name}</span>
        <span className="text-slate-600 ml-1">({fields.length} fields)</span>
      </button>
      {open && (
        <div className="mt-1 space-y-0.5">
          {fields.map((f, i) => (
            <div key={i} className="flex items-baseline gap-2 text-xs pl-2">
              <span className="text-cyan-300 font-mono">{f.name}</span>
              <span className="text-slate-500">:</span>
              <span className="text-yellow-300/80 font-mono">{f.type?.name || f.type?.ofType?.name || 'unknown'}</span>
              {f.description && <span className="text-slate-600 truncate max-w-xs">{f.description}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function GraphQLDiscovery() {
  const [url, setUrl] = useState('')
  const [authHeader, setAuthHeader] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [rawOpen, setRawOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [filter, setFilter] = useState('')

  async function run() {
    if (!url.trim()) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await api.graphqlIntrospect(url.trim(), authHeader.trim())
      setResult(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function copyRaw() {
    if (!result?.data) return
    navigator.clipboard.writeText(JSON.stringify(result.data, null, 2)).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const schema = result?.data?.__schema
  const types = schema?.types?.filter(t =>
    t.kind === 'OBJECT' &&
    !t.name.startsWith('__') &&
    (!filter || t.name.toLowerCase().includes(filter.toLowerCase()))
  ) || []

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs text-slate-400 mb-1">GraphQL Endpoint URL</label>
            <input
              className="input w-full font-mono text-sm"
              placeholder="https://target.com/graphql"
              value={url}
              onChange={e => setUrl(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && run()}
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Authorization Header (opcional)</label>
            <input
              className="input w-full font-mono text-sm"
              placeholder="Bearer eyJ..."
              value={authHeader}
              onChange={e => setAuthHeader(e.target.value)}
            />
          </div>
        </div>
        <button
          onClick={run}
          disabled={loading || !url.trim()}
          className="btn-primary flex items-center gap-2 disabled:opacity-50"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
          {loading ? 'Introspeção em andamento…' : 'Executar Introspection Query'}
        </button>
      </div>

      {error && (
        <div className="card p-3 border-red-500/30 bg-red-500/5 text-red-400 text-sm">{error}</div>
      )}

      {result && !error && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="text-xs text-slate-400">
              <span className="text-green-400 font-semibold">✓ Schema descoberto</span>
              {schema && (
                <span className="ml-2">— {types.length} tipos de objeto</span>
              )}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  className="input pl-7 text-xs w-36"
                  placeholder="Filtrar tipos…"
                  value={filter}
                  onChange={e => setFilter(e.target.value)}
                />
              </div>
              <button
                onClick={() => setRawOpen(o => !o)}
                className="btn-ghost text-xs py-1 px-2"
              >
                {rawOpen ? 'Ocultar JSON' : 'Ver JSON bruto'}
              </button>
              <button onClick={copyRaw} className="btn-ghost text-xs py-1 px-2 flex items-center gap-1">
                {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          {rawOpen && (
            <pre className="code-block text-xs overflow-auto max-h-64 whitespace-pre-wrap break-all">
              {JSON.stringify(result.data, null, 2)}
            </pre>
          )}

          {schema && (
            <div className="card p-4 space-y-3">
              <div className="grid grid-cols-3 gap-3 text-xs text-center">
                {[
                  { label: 'Query Type', val: schema.queryType?.name },
                  { label: 'Mutation Type', val: schema.mutationType?.name },
                  { label: 'Subscription Type', val: schema.subscriptionType?.name },
                ].map(({ label, val }) => (
                  <div key={label} className="card p-2">
                    <div className="text-slate-500">{label}</div>
                    <div className={val ? 'text-cyber-accent font-mono' : 'text-slate-600'}>
                      {val || 'none'}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                {types.length === 0 ? (
                  <p className="text-xs text-slate-500">Nenhum tipo encontrado.</p>
                ) : (
                  types.map(t => <TypeNode key={t.name} type={t} depth={0} />)
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
