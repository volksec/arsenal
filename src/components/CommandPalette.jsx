import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import {
  Search, Bug, Target, Wrench, Zap, Terminal, FileText, Globe,
  KeyRound, Images, GitMerge, Shield, ClipboardList, Share2,
  LayoutDashboard, StickyNote, Clock, BarChart2, Network,
  ArrowRight, X, Hash,
} from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage.js'

const SEVERITY_COLOR = {
  critical: 'text-red-400', high: 'text-orange-400',
  medium: 'text-yellow-400', low: 'text-blue-400', info: 'text-slate-400',
}

// Static nav items
const NAV_ITEMS = [
  { id: 'dashboard',   label: 'Dashboard',            icon: LayoutDashboard, category: 'Navegação' },
  { id: 'targets',     label: 'Targets',              icon: Target,          category: 'Navegação' },
  { id: 'findings',    label: 'Findings',             icon: Bug,             category: 'Navegação' },
  { id: 'tools',       label: 'Tools',                icon: Wrench,          category: 'Navegação' },
  { id: 'autorecon',   label: 'Auto Recon',           icon: Terminal,        category: 'Navegação' },
  { id: 'notes',       label: 'Notes',                icon: StickyNote,      category: 'Navegação' },
  { id: 'osintgraph',  label: 'OSINT Graph',          icon: Share2,          category: 'Navegação' },
  { id: 'executive',   label: 'Executive Dashboard',  icon: BarChart2,       category: 'Navegação' },
  { id: 'timeline',    label: 'Vuln Timeline',        icon: Clock,           category: 'Navegação' },
  { id: 'attackmap',   label: 'Attack Surface Map',   icon: Network,         category: 'Navegação' },
  { id: 'vault',       label: 'Vault',                icon: KeyRound,        category: 'Navegação' },
  { id: 'payloads',    label: 'Payloads',             icon: Zap,             category: 'Navegação' },
  { id: 'reports',     label: 'Report Templates',     icon: FileText,        category: 'Navegação' },
  { id: 'checklists',  label: 'Checklists',           icon: ClipboardList,   category: 'Navegação' },
]

export default function CommandPalette({ onNavigate, onClose }) {
  const [query, setQuery]           = useState('')
  const [cursor, setCursor]         = useState(0)
  const inputRef                    = useRef(null)
  const listRef                     = useRef(null)

  // Data sources
  const [findings]    = useLocalStorage('pa::findings', [])
  const [targets]     = useLocalStorage('pa::targets', [])
  const [credentials] = useLocalStorage('pa::credentials', [])
  const [evidence]    = useLocalStorage('pa::evidence', [])
  const [attackPaths] = useLocalStorage('pa::attack-paths', [])
  const [netServices] = useLocalStorage('pa::network-services', [])

  useEffect(() => { inputRef.current?.focus() }, [])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) {
      // Show recents / top items when empty
      return [
        ...NAV_ITEMS.slice(0, 6),
        ...findings.slice(0, 4).map(f => ({
          id: `finding:${f.id}`, label: f.title,
          sub: `${f.severity} · ${f.targetName || '—'}`,
          icon: Bug, category: 'Findings',
          action: () => onNavigate('findings'),
          color: SEVERITY_COLOR[f.severity],
        })),
        ...targets.slice(0, 3).map(t => ({
          id: `target:${t.id}`, label: t.name,
          sub: t.scope || 'target',
          icon: Target, category: 'Targets',
          action: () => onNavigate('targets'),
        })),
      ]
    }

    const items = []

    // Nav items
    NAV_ITEMS.forEach(n => {
      if (n.label.toLowerCase().includes(q)) items.push(n)
    })

    // Findings
    findings.forEach(f => {
      if (
        f.title?.toLowerCase().includes(q) ||
        f.targetName?.toLowerCase().includes(q) ||
        f.description?.toLowerCase().includes(q) ||
        f.cveId?.toLowerCase().includes(q)
      ) {
        items.push({
          id: `finding:${f.id}`,
          label: f.title,
          sub: `${f.severity} · ${f.targetName || '—'} · ${f.status}`,
          icon: Bug,
          category: 'Findings',
          color: SEVERITY_COLOR[f.severity],
          action: () => onNavigate('findings'),
        })
      }
    })

    // Targets
    targets.forEach(t => {
      if (t.name?.toLowerCase().includes(q) || t.scope?.toLowerCase().includes(q)) {
        items.push({
          id: `target:${t.id}`,
          label: t.name,
          sub: t.scope || '',
          icon: Target,
          category: 'Targets',
          action: () => onNavigate('targets'),
        })
      }
    })

    // Credentials
    credentials.forEach(c => {
      if (
        c.username?.toLowerCase().includes(q) ||
        c.source?.toLowerCase().includes(q) ||
        c.target?.toLowerCase().includes(q)
      ) {
        items.push({
          id: `cred:${c.id}`,
          label: c.username || '(no username)',
          sub: `${c.type} · ${c.source || '—'} → ${c.target || '—'}`,
          icon: KeyRound,
          category: 'Credentials',
          action: () => onNavigate('tools'),
        })
      }
    })

    // Network services
    netServices.forEach(s => {
      if (
        s.host?.toLowerCase().includes(q) ||
        s.service?.toLowerCase().includes(q) ||
        s.port?.toString().includes(q)
      ) {
        items.push({
          id: `svc:${s.id}`,
          label: `${s.host}:${s.port}`,
          sub: `${s.service || ''} · ${s.state} · ${s.risk}`,
          icon: Network,
          category: 'Network Services',
          action: () => onNavigate('tools'),
        })
      }
    })

    // Evidence
    evidence.forEach(e => {
      if (
        e.filename?.toLowerCase().includes(q) ||
        e.caption?.toLowerCase().includes(q) ||
        e.tags?.some(t => t.toLowerCase().includes(q))
      ) {
        items.push({
          id: `ev:${e.id}`,
          label: e.filename,
          sub: e.caption || e.tags?.join(', ') || '',
          icon: Images,
          category: 'Evidence',
          action: () => onNavigate('tools'),
        })
      }
    })

    // Attack paths
    attackPaths.forEach(p => {
      if (p.name?.toLowerCase().includes(q) || p.objective?.toLowerCase().includes(q)) {
        items.push({
          id: `ap:${p.id}`,
          label: p.name,
          sub: p.objective || `${p.steps?.length || 0} steps`,
          icon: GitMerge,
          category: 'Attack Paths',
          action: () => onNavigate('tools'),
        })
      }
    })

    return items.slice(0, 25)
  }, [query, findings, targets, credentials, evidence, attackPaths, netServices])

  // Group results by category
  const grouped = useMemo(() => {
    const groups = {}
    results.forEach((r, i) => {
      const cat = r.category || 'Outros'
      if (!groups[cat]) groups[cat] = []
      groups[cat].push({ ...r, _idx: i })
    })
    return groups
  }, [results])

  useEffect(() => { setCursor(0) }, [query])

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setCursor(c => Math.min(c + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setCursor(c => Math.max(c - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = results[cursor]
      if (item) activate(item)
    } else if (e.key === 'Escape') {
      onClose()
    }
  }, [cursor, results])

  function activate(item) {
    if (item.action) item.action()
    else if (item.id && !item.id.includes(':')) onNavigate(item.id)
    onClose()
  }

  // Scroll cursor into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${cursor}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  return (
    <div className="fixed inset-0 bg-black/70 flex items-start justify-center z-[100] pt-20 px-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-cyber-bg border border-cyber-border rounded-xl shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-cyber-border">
          <Search size={16} className="text-slate-500 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Buscar findings, targets, credenciais, serviços..."
            className="flex-1 bg-transparent text-sm text-slate-200 placeholder-slate-600 outline-none"
          />
          {query && (
            <button onClick={() => setQuery('')} className="text-slate-600 hover:text-slate-400">
              <X size={14} />
            </button>
          )}
          <kbd className="text-[10px] text-slate-600 border border-slate-700 rounded px-1.5 py-0.5">Esc</kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-96 overflow-y-auto py-2">
          {results.length === 0 ? (
            <div className="text-center py-10 text-slate-600 text-sm">Nenhum resultado para "{query}"</div>
          ) : (
            Object.entries(grouped).map(([cat, items]) => (
              <div key={cat}>
                <div className="px-4 py-1.5 text-[10px] text-slate-600 uppercase tracking-wider font-semibold">{cat}</div>
                {items.map(item => {
                  const Icon = item.icon || Hash
                  const isActive = item._idx === cursor
                  return (
                    <button
                      key={item.id}
                      data-idx={item._idx}
                      onClick={() => activate(item)}
                      onMouseEnter={() => setCursor(item._idx)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                        isActive ? 'bg-cyber-accent/10' : 'hover:bg-cyber-panel/50'
                      }`}
                    >
                      <Icon size={15} className={item.color || 'text-slate-500'} />
                      <div className="flex-1 min-w-0">
                        <div className={`text-sm truncate ${item.color || 'text-slate-200'}`}>{item.label}</div>
                        {item.sub && (
                          <div className="text-[10px] text-slate-500 truncate">{item.sub}</div>
                        )}
                      </div>
                      {isActive && <ArrowRight size={13} className="text-slate-600 shrink-0" />}
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-cyber-border/50 flex items-center gap-4 text-[10px] text-slate-600">
          <span><kbd className="border border-slate-700 rounded px-1 py-0.5">↑↓</kbd> navegar</span>
          <span><kbd className="border border-slate-700 rounded px-1 py-0.5">Enter</kbd> selecionar</span>
          <span><kbd className="border border-slate-700 rounded px-1 py-0.5">Esc</kbd> fechar</span>
          <span className="ml-auto">{results.length} resultado{results.length !== 1 ? 's' : ''}</span>
        </div>
      </div>
    </div>
  )
}
