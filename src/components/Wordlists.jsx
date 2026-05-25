import { useState, useMemo } from 'react'
import { List, Plus, Trash2, Download, Search, Edit2, Check, X } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import CopyButton from './CopyButton.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { uid, downloadFile } from '../lib/utils.js'

const BUILTIN = [
  {
    id: 'builtin-dirs',
    name: 'Diretórios comuns',
    description: 'Diretórios frequentemente expostos em aplicações web',
    builtin: true,
    items: [
      'admin', 'administrator', 'login', 'wp-admin', 'wp-login.php', 'dashboard',
      'cpanel', 'phpmyadmin', 'adminer', 'api', 'api/v1', 'api/v2', 'graphql',
      'swagger', 'swagger-ui', 'openapi', 'docs', 'redoc', 'debug', 'test',
      'staging', 'dev', 'backup', 'old', 'bak', '.git', '.env', '.htaccess',
      'config', 'configuration', 'settings', 'setup', 'install', 'phpinfo.php',
      'info.php', 'server-status', 'server-info', 'metrics', 'health', 'status',
      'robots.txt', 'sitemap.xml', '.DS_Store', 'web.config', 'Thumbs.db'
    ]
  },
  {
    id: 'builtin-params',
    name: 'Parâmetros para fuzzing',
    description: 'Nomes de parâmetros comuns em GET/POST',
    builtin: true,
    items: [
      'id', 'user', 'username', 'email', 'password', 'token', 'key', 'secret',
      'api_key', 'access_token', 'auth', 'session', 'csrf', 'redirect', 'url',
      'next', 'return', 'returnUrl', 'callback', 'file', 'path', 'dir', 'page',
      'include', 'require', 'load', 'read', 'upload', 'download', 'cmd', 'exec',
      'command', 'query', 'search', 'q', 'debug', 'test', 'action', 'method',
      'format', 'output', 'type', 'name', 'value', 'data', 'src', 'href', 'ref'
    ]
  },
  {
    id: 'builtin-extensions',
    name: 'Extensões de arquivo',
    description: 'Extensões para brute-force de arquivos',
    builtin: true,
    items: [
      '.php', '.asp', '.aspx', '.jsp', '.jspx', '.cfm', '.py', '.rb', '.pl',
      '.cgi', '.sh', '.bat', '.ps1', '.txt', '.log', '.bak', '.backup', '.old',
      '.orig', '.tmp', '.swp', '.sql', '.db', '.sqlite', '.mdb', '.csv',
      '.xml', '.json', '.yaml', '.yml', '.env', '.config', '.cfg', '.ini',
      '.conf', '.key', '.pem', '.crt', '.p12', '.pfx', '.zip', '.tar.gz',
      '.tar', '.gz', '.7z', '.rar', '.pdf', '.docx', '.xlsx'
    ]
  },
  {
    id: 'builtin-subdomains',
    name: 'Subdomínios frequentes',
    description: 'Subdomínios comuns para descoberta de superfície de ataque',
    builtin: true,
    items: [
      'www', 'mail', 'remote', 'blog', 'webmail', 'server', 'ns1', 'ns2',
      'smtp', 'secure', 'vpn', 'ftp', 'dev', 'staging', 'test', 'portal',
      'beta', 'demo', 'api', 'api2', 'admin', 'app', 'dashboard', 'mobile',
      'static', 'cdn', 'assets', 'media', 'img', 'images', 'download',
      'upload', 'store', 'shop', 'support', 'help', 'docs', 'status',
      'monitor', 'git', 'gitlab', 'jira', 'confluence', 'jenkins', 'ci',
      'registry', 'docker', 'kubernetes', 'k8s', 'internal', 'intranet'
    ]
  },
  {
    id: 'builtin-api-paths',
    name: 'Paths de API REST',
    description: 'Rotas comuns em APIs REST modernas',
    builtin: true,
    items: [
      '/api/v1/users', '/api/v1/users/me', '/api/v1/admin', '/api/v1/auth',
      '/api/v1/login', '/api/v1/logout', '/api/v1/register', '/api/v1/profile',
      '/api/v1/settings', '/api/v1/config', '/api/v1/debug', '/api/v1/health',
      '/api/v2/users', '/api/v2/admin', '/api/v2/auth', '/api/v2/config',
      '/v1/users', '/v2/users', '/internal/api', '/internal/admin',
      '/actuator', '/actuator/env', '/actuator/heapdump', '/actuator/trace',
      '/.well-known/security.txt', '/.well-known/openid-configuration',
      '/oauth/token', '/oauth/authorize', '/auth/callback', '/auth/token'
    ]
  }
]

export default function Wordlists() {
  const [custom, setCustom] = useLocalStorage('pa::wordlists', [])
  const [activeId, setActiveId] = useState(BUILTIN[0].id)
  const [query, setQuery] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newItems, setNewItems] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editItems, setEditItems] = useState('')
  const [editName, setEditName] = useState('')

  const allLists = useMemo(() => [
    ...BUILTIN,
    ...custom.map(c => ({ ...c, builtin: false }))
  ], [custom])

  const active = useMemo(() => allLists.find(l => l.id === activeId) || allLists[0], [allLists, activeId])

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return active?.items || []
    return (active?.items || []).filter(i => i.toLowerCase().includes(q))
  }, [active, query])

  function addWordlist() {
    if (!newName.trim() || !newItems.trim()) return
    const items = newItems.split(/[\n,]/).map(s => s.trim()).filter(Boolean)
    const wl = {
      id: uid('wl'),
      name: newName.trim(),
      description: newDesc.trim() || `${items.length} entradas`,
      items,
      builtin: false
    }
    setCustom([...custom, wl])
    setActiveId(wl.id)
    setShowAdd(false)
    setNewName(''); setNewDesc(''); setNewItems('')
  }

  function deleteWordlist(id) {
    if (!confirm('Remover esta wordlist?')) return
    setCustom(custom.filter(c => c.id !== id))
    if (activeId === id) setActiveId(BUILTIN[0].id)
  }

  function startEdit(wl) {
    setEditingId(wl.id)
    setEditName(wl.name)
    setEditItems(wl.items.join('\n'))
  }

  function saveEdit() {
    const items = editItems.split(/[\n,]/).map(s => s.trim()).filter(Boolean)
    setCustom(custom.map(c => c.id === editingId
      ? { ...c, name: editName.trim() || c.name, items, description: `${items.length} entradas` }
      : c
    ))
    setEditingId(null)
  }

  function downloadWordlist(wl) {
    downloadFile(
      `${wl.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`,
      wl.items.join('\n'),
      'text/plain'
    )
  }

  return (
    <>
      <PageHeader
        icon={List}
        title="Wordlists"
        subtitle="Wordlists customizadas e curadas para fuzzing, recon e enumeração"
        actions={
          <button onClick={() => setShowAdd(!showAdd)} className="btn-primary text-xs">
            <Plus size={13} /> Nova Wordlist
          </button>
        }
      />

      {showAdd && (
        <div className="card p-4 mb-4 border-cyber-accent/20">
          <div className="text-sm font-semibold text-slate-100 mb-3">Nova Wordlist</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="label">Nome *</label>
              <input
                className="input text-sm"
                placeholder="Ex: Endpoints admin"
                value={newName}
                onChange={e => setNewName(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Descrição</label>
              <input
                className="input text-sm"
                placeholder="Opcional"
                value={newDesc}
                onChange={e => setNewDesc(e.target.value)}
              />
            </div>
          </div>
          <div className="mb-3">
            <label className="label">Entradas (uma por linha ou separadas por vírgula) *</label>
            <textarea
              className="input font-mono text-xs min-h-[120px]"
              placeholder="/admin&#10;/api/v1/users&#10;/dashboard&#10;..."
              value={newItems}
              onChange={e => setNewItems(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <button onClick={addWordlist} className="btn-primary text-xs">Salvar</button>
            <button onClick={() => setShowAdd(false)} className="btn-ghost text-xs">Cancelar</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <aside className="lg:col-span-1 space-y-1">
          <div className="text-[10px] uppercase tracking-widest text-slate-500 px-2 mb-1">Builtin</div>
          {BUILTIN.map(wl => (
            <button
              key={wl.id}
              onClick={() => setActiveId(wl.id)}
              className={
                'w-full text-left px-3 py-2 rounded-md text-sm transition-colors ' +
                (wl.id === activeId
                  ? 'bg-cyber-accent/10 text-cyber-accent border border-cyber-accent/30'
                  : 'text-slate-300 hover:bg-cyber-card border border-transparent')
              }
            >
              <div className="font-medium text-xs">{wl.name}</div>
              <div className="text-[10px] text-slate-500">{wl.items.length} entradas</div>
            </button>
          ))}

          {custom.length > 0 && (
            <>
              <div className="text-[10px] uppercase tracking-widest text-slate-500 px-2 pt-3 pb-1">Minhas Wordlists</div>
              {custom.map(wl => (
                <button
                  key={wl.id}
                  onClick={() => setActiveId(wl.id)}
                  className={
                    'w-full text-left px-3 py-2 rounded-md text-sm transition-colors ' +
                    (wl.id === activeId
                      ? 'bg-cyber-accent2/10 text-cyber-accent2 border border-cyber-accent2/30'
                      : 'text-slate-300 hover:bg-cyber-card border border-transparent')
                  }
                >
                  <div className="font-medium text-xs">{wl.name}</div>
                  <div className="text-[10px] text-slate-500">{wl.items.length} entradas</div>
                </button>
              ))}
            </>
          )}
        </aside>

        <section className="lg:col-span-3 space-y-3">
          {active && (
            <>
              <div className="card p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex-1 min-w-0">
                    {editingId === active.id ? (
                      <input
                        className="input text-sm font-semibold mb-1 w-full"
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                      />
                    ) : (
                      <h2 className="font-semibold text-slate-100 text-sm">{active.name}</h2>
                    )}
                    <p className="text-xs text-slate-400 mt-0.5">{active.description}</p>
                    <span className="chip mt-2 inline-flex">{active.items.length} entradas</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <CopyButton value={active.items.join('\n')} />
                    <button onClick={() => downloadWordlist(active)} className="btn-ghost text-xs px-2 py-1">
                      <Download size={13} /> .txt
                    </button>
                    {!active.builtin && editingId !== active.id && (
                      <button onClick={() => startEdit(active)} className="btn-ghost text-xs px-2 py-1">
                        <Edit2 size={13} /> Editar
                      </button>
                    )}
                    {editingId === active.id && (
                      <>
                        <button onClick={saveEdit} className="btn-primary text-xs px-2 py-1">
                          <Check size={13} /> Salvar
                        </button>
                        <button onClick={() => setEditingId(null)} className="btn-ghost text-xs px-2 py-1">
                          <X size={13} />
                        </button>
                      </>
                    )}
                    {!active.builtin && editingId !== active.id && (
                      <button
                        onClick={() => deleteWordlist(active.id)}
                        className="btn-ghost text-xs px-2 py-1 text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {editingId !== active.id && (
                  <div className="relative mt-3">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      className="input pl-8 text-sm"
                      placeholder="Filtrar entradas..."
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {editingId === active.id ? (
                <div className="card p-4">
                  <label className="label">Entradas (uma por linha ou separadas por vírgula)</label>
                  <textarea
                    className="input font-mono text-xs min-h-[300px]"
                    value={editItems}
                    onChange={e => setEditItems(e.target.value)}
                  />
                </div>
              ) : (
                <div className="card p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                    {filteredItems.length === 0 ? (
                      <div className="col-span-full text-xs text-slate-500 text-center py-4">
                        Nenhuma entrada encontrada.
                      </div>
                    ) : filteredItems.map((item, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between group bg-cyber-bg/50 border border-cyber-border/40 rounded px-2 py-1 hover:border-cyber-accent/30 transition-colors"
                      >
                        <span className="font-mono text-xs text-slate-300 truncate">{item}</span>
                        <CopyButton value={item} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    ))}
                  </div>
                  {query && filteredItems.length > 0 && (
                    <div className="text-[10px] text-slate-500 mt-2 text-right">
                      {filteredItems.length} de {active.items.length} entradas
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  )
}
