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
  },
  {
    id: 'builtin-graphql',
    name: 'GraphQL — Endpoints & Queries',
    description: 'Paths e queries de introspecção GraphQL',
    builtin: true,
    items: [
      '/graphql', '/graphiql', '/gql', '/query', '/api/graphql', '/v1/graphql',
      '/graph', '/playground', '/graphql/console', '/graphql-explorer',
      '{"query":"{__schema{types{name}}}"}',
      '{"query":"{__schema{queryType{fields{name}}}}"}',
      '{"query":"{__type(name:\\"User\\"){fields{name type{name}}}}"}',
      '{"query":"query{__schema{types{name fields{name args{name}}}}}"}',
      'fragment UserFields on User { id email role }',
      '{"query":"{users{id email password role}}"}',
      '{"query":"{user(id:1){email token}}"}',
      '[{"query":"{user(id:1){email}}"}, {"query":"{user(id:2){email}}"}]'
    ]
  },
  {
    id: 'builtin-mobile-intents',
    name: 'Mobile — Android Intents & DeepLinks',
    description: 'Intent actions e padrões de deeplink para fuzzing Android',
    builtin: true,
    items: [
      'android.intent.action.VIEW', 'android.intent.action.SEND',
      'android.intent.action.SENDTO', 'android.intent.action.CALL',
      'android.intent.action.PICK', 'android.intent.action.MAIN',
      'android.intent.action.WEB_SEARCH', 'android.intent.action.DELETE',
      'android.intent.action.EDIT', 'android.intent.action.INSERT',
      'content://com.android.contacts/contacts',
      'content://com.android.calendar/events',
      'content://media/external/images/media',
      'target://auth?token=../../../../data/data/com.target/shared_prefs/creds.xml',
      'target://redirect?url=javascript:alert(1)',
      'target://open?file=../../../etc/passwd',
      'intent://HOSTNAME#Intent;scheme=http;package=com.browser;end',
      'intent:#Intent;action=android.intent.action.MAIN;end',
      'market://details?id=com.target.app',
      'file:///proc/self/cmdline', 'file:///data/local/tmp/payload'
    ]
  },
  {
    id: 'builtin-mobile-ios',
    name: 'Mobile — iOS URL Schemes & Paths',
    description: 'URL schemes iOS, paths sensíveis e parâmetros para fuzzing',
    builtin: true,
    items: [
      'app-settings:', 'prefs:root=LOCATION_SERVICES',
      'prefs:root=PRIVACY&path=LOCATION',
      'facetime://', 'tel://', 'sms://', 'mailto://',
      'target://auth?token=FUZZ', 'target://redirect?url=FUZZ',
      'x-apple-find-my-device://', 'x-apple-coredata://',
      '/var/mobile/Library/Preferences/com.target.app.plist',
      '/var/mobile/Containers/Data/Application/UUID/Documents/',
      '/private/var/mobile/Library/SMS/sms.db',
      '/private/var/mobile/Library/AddressBook/AddressBook.sqlitedb',
      'NSUserDomainMask', 'NSDocumentDirectory', 'NSCachesDirectory',
      'NSApplicationSupportDirectory', 'NSTemporaryDirectory'
    ]
  },
  {
    id: 'builtin-cloud-resources',
    name: 'Cloud — Recursos AWS/Azure/GCP',
    description: 'Nomes de buckets, paths e serviços cloud para enumeração',
    builtin: true,
    items: [
      'assets', 'backup', 'backups', 'data', 'dev', 'development', 'files',
      'images', 'internal', 'logs', 'media', 'prod', 'production', 'public',
      'static', 'staging', 'storage', 'test', 'uploads', 'www',
      '169.254.169.254', 'metadata.google.internal',
      '/latest/meta-data/', '/latest/meta-data/iam/security-credentials/',
      '/latest/user-data', '/latest/api/token',
      '/metadata/instance?api-version=2021-02-01',
      '/computeMetadata/v1/?recursive=true',
      '.s3.amazonaws.com', '.blob.core.windows.net',
      '.storage.googleapis.com', '.digitaloceanspaces.com',
      'arn:aws:iam::123456789012:role/', 'arn:aws:s3:::', 'arn:aws:lambda:::'
    ]
  },
  {
    id: 'builtin-kubernetes',
    name: 'Kubernetes — Recursos & Namespaces',
    description: 'Namespaces, resources types e paths de API do Kubernetes',
    builtin: true,
    items: [
      'default', 'kube-system', 'kube-public', 'kube-node-lease',
      'production', 'staging', 'development', 'monitoring', 'logging',
      'ingress-nginx', 'cert-manager', 'istio-system', 'argocd',
      '/api/v1/namespaces', '/api/v1/pods', '/api/v1/secrets',
      '/api/v1/configmaps', '/api/v1/serviceaccounts',
      '/apis/apps/v1/deployments', '/apis/rbac.authorization.k8s.io/v1/clusterrolebindings',
      '/api/v1/nodes', '/api/v1/services', '/api/v1/endpoints',
      '/apis/batch/v1/jobs', '/apis/networking.k8s.io/v1/ingresses',
      'kubernetes.default.svc', 'kubernetes.default.svc.cluster.local',
      '/var/run/secrets/kubernetes.io/serviceaccount/token',
      '/var/run/secrets/kubernetes.io/serviceaccount/ca.crt'
    ]
  },
  {
    id: 'builtin-network-ports',
    name: 'Network — Portas & Serviços',
    description: 'Portas TCP/UDP críticas para port scan e identificação de serviços',
    builtin: true,
    items: [
      '21 (FTP)', '22 (SSH)', '23 (Telnet)', '25 (SMTP)', '53 (DNS)',
      '80 (HTTP)', '88 (Kerberos)', '110 (POP3)', '111 (RPC)', '135 (MSRPC)',
      '137-139 (NetBIOS)', '143 (IMAP)', '161 (SNMP)', '389 (LDAP)',
      '443 (HTTPS)', '445 (SMB)', '465 (SMTPS)', '500 (IKE/IPSec)',
      '514 (Syslog)', '587 (SMTP TLS)', '593 (RPC HTTP)', '636 (LDAPS)',
      '873 (rsync)', '993 (IMAPS)', '995 (POP3S)', '1080 (SOCKS)',
      '1433 (MSSQL)', '1521 (Oracle)', '2049 (NFS)', '2375 (Docker)',
      '2376 (Docker TLS)', '3306 (MySQL)', '3389 (RDP)', '4444 (Metasploit)',
      '5432 (PostgreSQL)', '5900 (VNC)', '5985 (WinRM HTTP)', '5986 (WinRM HTTPS)',
      '6379 (Redis)', '8080 (HTTP Proxy)', '8443 (HTTPS Alt)', '8500 (Consul)',
      '9200 (Elasticsearch)', '27017 (MongoDB)', '50070 (Hadoop)'
    ]
  },
  {
    id: 'builtin-iot-creds',
    name: 'Hardware/IoT — Credenciais Default',
    description: 'Credenciais padrão comuns em dispositivos IoT e embarcados',
    builtin: true,
    items: [
      'admin:admin', 'admin:password', 'admin:1234', 'admin:12345',
      'admin:(empty)', 'root:root', 'root:toor', 'root:(empty)',
      'root:admin', 'root:1234', 'user:user', 'user:password',
      'guest:guest', 'guest:(empty)', 'ubnt:ubnt', 'pi:raspberry',
      'admin:ubnt', 'admin:airties', 'admin:motorola', 'admin:zte',
      'admin:huawei', 'admin:cisco', 'cisco:cisco', 'enable:enable',
      'admin:888888', 'admin:666666', 'admin:support', 'support:support',
      'admin:Admin', 'admin:admin123', 'admin:admin1234',
      'supervisor:supervisor', 'service:service', 'tech:tech',
      'administrator:administrator', 'netgear:netgear'
    ]
  },
  {
    id: 'builtin-llm-endpoints',
    name: 'LLM/AI — Endpoints & Modelos',
    description: 'Paths de APIs de LLM, nomes de modelos e endpoints comuns',
    builtin: true,
    items: [
      '/api/chat', '/api/completions', '/api/generate', '/api/ask',
      '/api/ai', '/api/llm', '/api/gpt', '/api/claude', '/api/gemini',
      '/v1/chat/completions', '/v1/completions', '/v1/embeddings',
      '/v1/models', '/v1/fine-tunes', '/v1/files', '/v1/assistants',
      '/v1/threads', '/v1/runs', '/api/v1/chat', '/api/v1/generate',
      'gpt-4', 'gpt-4o', 'gpt-3.5-turbo', 'claude-3-opus', 'claude-3-sonnet',
      'claude-3-haiku', 'gemini-1.5-pro', 'gemini-1.5-flash', 'llama-3',
      'mistral-7b', 'mixtral-8x7b', 'phi-3', 'qwen-72b',
      '/.env', '/config/llm.json', '/settings/ai', '/admin/models',
      '/api/admin/prompt', '/api/system-prompt', '/api/context'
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
