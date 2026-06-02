import { useState, useMemo } from 'react'
import { Network, Plus, Trash2, X, Copy, Check, Filter, Download } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'

const PORT_STATES  = ['open', 'filtered', 'closed']
const PROTOCOLS    = ['tcp', 'udp']
const RISK_LEVELS  = ['critical', 'high', 'medium', 'low', 'info']

const WELL_KNOWN = {
  21: { name: 'FTP',       risk: 'high',   note: 'Plain-text credentials, anonymous login check' },
  22: { name: 'SSH',       risk: 'low',    note: 'Check for weak creds, old versions' },
  23: { name: 'Telnet',    risk: 'critical', note: 'Plain-text protocol — always report' },
  25: { name: 'SMTP',      risk: 'medium', note: 'Open relay, user enumeration' },
  53: { name: 'DNS',       risk: 'medium', note: 'Zone transfer, version disclosure' },
  80: { name: 'HTTP',      risk: 'medium', note: 'Web app attack surface' },
  110: { name: 'POP3',     risk: 'medium', note: 'Plain-text mail' },
  135: { name: 'RPC',      risk: 'high',   note: 'Windows RPC — potential lateral movement' },
  139: { name: 'NetBIOS',  risk: 'high',   note: 'SMB/NBT — enumeration, EternalBlue' },
  143: { name: 'IMAP',     risk: 'medium', note: 'Mail access' },
  161: { name: 'SNMP',     risk: 'high',   note: 'Community string brute-force, MIB dump' },
  389: { name: 'LDAP',     risk: 'high',   note: 'AD enumeration, null bind check' },
  443: { name: 'HTTPS',    risk: 'low',    note: 'TLS config, web app surface' },
  445: { name: 'SMB',      risk: 'critical', note: 'EternalBlue, pass-the-hash, relay' },
  1433: { name: 'MSSQL',   risk: 'high',   note: 'SA account, xp_cmdshell' },
  1521: { name: 'Oracle',  risk: 'high',   note: 'Default creds, TNS poison' },
  3306: { name: 'MySQL',   risk: 'high',   note: 'Remote access, default root' },
  3389: { name: 'RDP',     risk: 'critical', note: 'BlueKeep, brute-force, credential reuse' },
  5432: { name: 'PostgreSQL', risk: 'high', note: 'Default postgres user' },
  5900: { name: 'VNC',     risk: 'critical', note: 'Often no auth or weak password' },
  6379: { name: 'Redis',   risk: 'critical', note: 'Usually no auth — RCE via config write' },
  8080: { name: 'HTTP-alt',risk: 'medium', note: 'Dev server, proxy, alternate web app' },
  8443: { name: 'HTTPS-alt',risk: 'medium',note: 'Alternate HTTPS' },
  27017: { name: 'MongoDB', risk: 'critical', note: 'Often exposed without auth' },
}

const RISK_COLORS = {
  critical: 'text-red-400 border-red-500/30 bg-red-500/10',
  high:     'text-orange-400 border-orange-500/30 bg-orange-500/10',
  medium:   'text-yellow-400 border-yellow-500/30 bg-yellow-500/10',
  low:      'text-blue-400 border-blue-500/30 bg-blue-500/10',
  info:     'text-slate-400 border-slate-600/30 bg-slate-700/10',
}

function newService(host = '') {
  return {
    id: crypto.randomUUID(),
    host,
    port: '',
    protocol: 'tcp',
    state: 'open',
    service: '',
    version: '',
    risk: 'medium',
    notes: '',
    createdAt: new Date().toISOString(),
  }
}

function parseNmapLine(line) {
  // e.g. "80/tcp open http Apache httpd 2.4.54"
  const m = line.match(/^(\d+)\/(tcp|udp)\s+(open|filtered|closed)\s+(\S+)?\s*(.*)$/)
  if (!m) return null
  const port = parseInt(m[1])
  const known = WELL_KNOWN[port]
  return {
    id: crypto.randomUUID(),
    host: '',
    port: m[1],
    protocol: m[2],
    state: m[3],
    service: m[4] || (known?.name || ''),
    version: m[5]?.trim() || '',
    risk: known?.risk || 'info',
    notes: known?.note || '',
    createdAt: new Date().toISOString(),
  }
}

export default function NetworkServiceTracker() {
  const [services, setServices] = useLocalStorage('pa::network-services', [])
  const [form, setForm] = useState(null)
  const [filter, setFilter] = useState({ host: '', state: '', risk: '', search: '' })
  const [showFilters, setShowFilters] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [importText, setImportText] = useState('')
  const [importHost, setImportHost] = useState('')
  const [copied, setCopied] = useState(null)

  const hosts = [...new Set(services.map(s => s.host).filter(Boolean))].sort()

  const filtered = useMemo(() => {
    return services.filter(s => {
      if (filter.host && s.host !== filter.host) return false
      if (filter.state && s.state !== filter.state) return false
      if (filter.risk && s.risk !== filter.risk) return false
      if (filter.search) {
        const q = filter.search.toLowerCase()
        return s.host?.toLowerCase().includes(q) || s.service?.toLowerCase().includes(q) ||
               s.port?.toString().includes(q) || s.notes?.toLowerCase().includes(q) ||
               s.version?.toLowerCase().includes(q)
      }
      return true
    })
  }, [services, filter])

  const stats = useMemo(() => {
    const byRisk = {}
    services.forEach(s => { byRisk[s.risk] = (byRisk[s.risk] || 0) + 1 })
    return { total: services.length, hosts: hosts.length, byRisk }
  }, [services, hosts])

  const handleSave = () => {
    if (!form) return
    const portNum = parseInt(form.port)
    const auto = WELL_KNOWN[portNum]
    const enriched = {
      ...form,
      service: form.service || auto?.name || '',
      notes: form.notes || auto?.note || '',
      risk: form.risk !== 'medium' ? form.risk : (auto?.risk || 'medium'),
    }
    if (form._editing) {
      const { _editing, ...data } = enriched
      setServices(services.map(s => s.id === data.id ? data : s))
    } else {
      setServices([...services, enriched])
    }
    setForm(null)
  }

  const handleDelete = (id) => setServices(services.filter(s => s.id !== id))

  const handleCopy = (text, key) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key); setTimeout(() => setCopied(null), 1500)
    })
  }

  const handleImport = () => {
    const lines = importText.split('\n').map(l => l.trim()).filter(Boolean)
    const parsed = lines.map(line => {
      const s = parseNmapLine(line)
      if (!s) return null
      return { ...s, host: importHost || s.host }
    }).filter(Boolean)
    if (parsed.length > 0) {
      setServices([...services, ...parsed])
    }
    setImportText('')
    setImportHost('')
    setShowImport(false)
  }

  const handleExport = () => {
    const lines = ['host,port,protocol,state,service,version,risk,notes']
    filtered.forEach(s => {
      lines.push([s.host, s.port, s.protocol, s.state, s.service, s.version, s.risk, s.notes]
        .map(v => `"${(v || '').replace(/"/g, '""')}"`)
        .join(','))
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'network-services.csv'
    document.body.appendChild(a); a.click()
    document.body.removeChild(a); URL.revokeObjectURL(url)
  }

  const portHint = form?.port ? WELL_KNOWN[parseInt(form.port)] : null

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Network size={18} className="text-cyber-accent" />
            <h2 className="text-sm font-semibold text-slate-200">Network Service Tracker</h2>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowImport(!showImport)}
              className="px-3 py-1.5 text-xs border border-cyber-border rounded-md text-slate-400 hover:border-cyber-accent/50 transition-colors"
            >
              Import Nmap
            </button>
            {services.length > 0 && (
              <button onClick={handleExport} className="flex items-center gap-1 px-3 py-1.5 text-xs border border-cyber-border rounded-md text-slate-400 hover:border-cyber-accent/50 transition-colors">
                <Download size={12} /> CSV
              </button>
            )}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`px-3 py-1.5 text-xs border rounded-md transition-colors flex items-center gap-1 ${
                showFilters || filter.host || filter.state || filter.risk || filter.search
                  ? 'border-cyber-accent text-cyber-accent bg-cyber-accent/10'
                  : 'border-cyber-border text-slate-400 hover:border-cyber-accent/30'
              }`}
            >
              <Filter size={12} /> Filtrar
            </button>
            <button
              onClick={() => setForm(newService())}
              className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Plus size={13} /> Adicionar
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
          <div className="bg-cyber-panel border border-cyber-border rounded-md p-2.5 text-center">
            <div className="text-lg font-bold text-cyber-accent">{stats.total}</div>
            <div className="text-[10px] text-slate-500">Serviços</div>
          </div>
          <div className="bg-cyber-panel border border-cyber-border rounded-md p-2.5 text-center">
            <div className="text-lg font-bold text-slate-200">{stats.hosts}</div>
            <div className="text-[10px] text-slate-500">Hosts</div>
          </div>
          {RISK_LEVELS.filter(r => stats.byRisk[r]).map(r => (
            <div key={r} className={`rounded-md border p-2.5 text-center ${RISK_COLORS[r]}`}>
              <div className="text-lg font-bold">{stats.byRisk[r]}</div>
              <div className="text-[10px] capitalize">{r}</div>
            </div>
          ))}
        </div>

        {/* Import nmap */}
        {showImport && (
          <div className="mb-4 p-4 bg-cyber-panel border border-cyber-border rounded-md space-y-3">
            <div className="text-xs font-semibold text-slate-300">Import saída do Nmap</div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Host / IP</label>
              <input
                value={importHost}
                onChange={e => setImportHost(e.target.value)}
                placeholder="192.168.1.1"
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 font-mono placeholder-slate-600"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Cole linhas do nmap (ex: 80/tcp open http Apache...)</label>
              <textarea
                value={importText}
                onChange={e => setImportText(e.target.value)}
                rows={5}
                placeholder={'80/tcp   open  http    Apache httpd 2.4.54\n443/tcp  open  https   nginx 1.23\n22/tcp   open  ssh     OpenSSH 8.9'}
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 font-mono placeholder-slate-600 resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => { setShowImport(false); setImportText(''); setImportHost('') }} className="text-xs text-slate-500 hover:text-slate-300 px-3 py-1.5">Cancelar</button>
              <button onClick={handleImport} disabled={!importText.trim()} className="btn-primary px-3 py-1.5 text-xs disabled:opacity-40">Importar</button>
            </div>
          </div>
        )}

        {/* Filters */}
        {showFilters && (
          <div className="mb-4 p-3 bg-cyber-panel border border-cyber-border rounded-md grid grid-cols-2 sm:grid-cols-4 gap-3">
            <input
              placeholder="Buscar..."
              value={filter.search}
              onChange={e => setFilter({ ...filter, search: e.target.value })}
              className="bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
            />
            <select value={filter.host} onChange={e => setFilter({ ...filter, host: e.target.value })}
              className="bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200">
              <option value="">Todos os hosts</option>
              {hosts.map(h => <option key={h}>{h}</option>)}
            </select>
            <select value={filter.state} onChange={e => setFilter({ ...filter, state: e.target.value })}
              className="bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200">
              <option value="">Todos os estados</option>
              {PORT_STATES.map(s => <option key={s}>{s}</option>)}
            </select>
            <select value={filter.risk} onChange={e => setFilter({ ...filter, risk: e.target.value })}
              className="bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200">
              <option value="">Todos os riscos</option>
              {RISK_LEVELS.map(r => <option key={r}>{r}</option>)}
            </select>
          </div>
        )}

        {/* Table */}
        {filtered.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-sm">
            {services.length === 0
              ? 'Nenhum serviço registrado. Adicione manualmente ou importe saída do Nmap.'
              : 'Nenhum resultado para os filtros aplicados.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-500 border-b border-cyber-border">
                  <th className="text-left py-2 pr-3 font-medium">Host</th>
                  <th className="text-left py-2 pr-3 font-medium">Porta</th>
                  <th className="text-left py-2 pr-3 font-medium">Proto</th>
                  <th className="text-left py-2 pr-3 font-medium">Estado</th>
                  <th className="text-left py-2 pr-3 font-medium">Serviço</th>
                  <th className="text-left py-2 pr-3 font-medium">Versão</th>
                  <th className="text-left py-2 pr-3 font-medium">Risco</th>
                  <th className="text-left py-2 font-medium">Notas</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-cyber-border/30">
                {filtered.map(s => (
                  <tr key={s.id} className="hover:bg-cyber-panel/30 group transition-colors">
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-slate-200">{s.host || <span className="text-slate-600 italic">—</span>}</span>
                        {s.host && (
                          <button onClick={() => handleCopy(s.host, `h-${s.id}`)} className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-cyber-accent transition-all">
                            {copied === `h-${s.id}` ? <Check size={10} className="text-green-400" /> : <Copy size={10} />}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-2 pr-3 font-mono font-bold text-cyber-accent">{s.port}</td>
                    <td className="py-2 pr-3 text-slate-500">{s.protocol}</td>
                    <td className="py-2 pr-3">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                        s.state === 'open' ? 'bg-green-500/15 text-green-400' :
                        s.state === 'filtered' ? 'bg-yellow-500/15 text-yellow-400' :
                        'bg-slate-600/20 text-slate-500'
                      }`}>{s.state}</span>
                    </td>
                    <td className="py-2 pr-3 text-slate-300">{s.service || '—'}</td>
                    <td className="py-2 pr-3 text-slate-400 max-w-[120px] truncate font-mono" title={s.version}>{s.version || '—'}</td>
                    <td className="py-2 pr-3">
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${RISK_COLORS[s.risk]}`}>
                        {s.risk}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-slate-500 max-w-[160px] truncate" title={s.notes}>{s.notes || '—'}</td>
                    <td className="py-2">
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => setForm({ ...s, _editing: true })} className="text-slate-400 hover:text-cyber-accent text-xs">Edit</button>
                        <button onClick={() => handleDelete(s.id)} className="text-slate-500 hover:text-red-400 transition-colors"><Trash2 size={12} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {form && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="card p-6 w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-200">{form._editing ? 'Editar Serviço' : 'Adicionar Serviço'}</h3>
              <button onClick={() => setForm(null)} className="text-slate-500 hover:text-slate-300"><X size={14} /></button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Host / IP</label>
                <input value={form.host} onChange={e => setForm({ ...form, host: e.target.value })}
                  placeholder="192.168.1.1"
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 font-mono placeholder-slate-600" />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Porta</label>
                <input value={form.port} onChange={e => setForm({ ...form, port: e.target.value })}
                  placeholder="80"
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 font-mono placeholder-slate-600" />
              </div>
            </div>

            {portHint && (
              <div className="px-3 py-2 bg-cyber-panel border border-cyber-accent/20 rounded-md text-[10px] text-slate-400">
                <span className="text-cyber-accent font-medium">{portHint.name}</span> — {portHint.note}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Protocolo</label>
                <select value={form.protocol} onChange={e => setForm({ ...form, protocol: e.target.value })}
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200">
                  {PROTOCOLS.map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Estado</label>
                <select value={form.state} onChange={e => setForm({ ...form, state: e.target.value })}
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200">
                  {PORT_STATES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Risco</label>
                <select value={form.risk} onChange={e => setForm({ ...form, risk: e.target.value })}
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200">
                  {RISK_LEVELS.map(r => <option key={r}>{r}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Serviço</label>
                <input value={form.service} onChange={e => setForm({ ...form, service: e.target.value })}
                  placeholder="http, ssh, smb..."
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600" />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Versão / Banner</label>
                <input value={form.version} onChange={e => setForm({ ...form, version: e.target.value })}
                  placeholder="Apache 2.4.54"
                  className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 font-mono placeholder-slate-600" />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Notas / Vetores de Ataque</label>
              <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })}
                rows={2} placeholder="Observações, vetores identificados..."
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 resize-none" />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setForm(null)} className="px-4 py-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors">Cancelar</button>
              <button onClick={handleSave} disabled={!form.port} className="btn-primary px-4 py-1.5 text-xs disabled:opacity-40">
                {form._editing ? 'Salvar' : 'Adicionar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
