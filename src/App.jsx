import { useState, useEffect, useCallback } from 'react'
import {
  LayoutDashboard, Target, Bug, ListChecks, Zap, Wrench,
  Terminal, FileText, ShieldCheck, Download, Upload, Trash2, Github,
  List, Cloud, Crosshair, Activity, ScrollText, Radio, Users, Settings,
  LogOut, User, Wifi, WifiOff, ChevronRight, Sparkles, Trophy, RefreshCw, FolderOpen, BarChart2, Network, Clock, KeyRound, StickyNote, Share2, Search, CalendarClock, Users
} from 'lucide-react'
import { useLocalStorage, exportAllData, importAllData, clearAllData } from './hooks/useLocalStorage.js'
import { downloadFile } from './lib/utils.js'
import { api } from './lib/api.js'

// Existing offline modules
import Dashboard from './components/Dashboard.jsx'
import Targets from './components/Targets.jsx'
import Findings from './components/Findings.jsx'
import Checklists from './components/Checklists.jsx'
import Payloads from './components/Payloads.jsx'
import Tools from './components/Tools.jsx'
import ReconCommands from './components/ReconCommands.jsx'
import ReportTemplates from './components/ReportTemplates.jsx'
import Wordlists from './components/Wordlists.jsx'
import SyncModal from './components/SyncModal.jsx'
import Personas from './components/Personas.jsx'
import Projects from './components/Projects.jsx'

// Backend-powered modules
import LoginPage from './components/LoginPage.jsx'
import AutoRecon from './components/AutoRecon.jsx'
import JobReport from './components/JobReport.jsx'
import SystemMonitor from './components/SystemMonitor.jsx'
import LogsView from './components/LogsView.jsx'
import MonitorsView from './components/MonitorsView.jsx'
import UserManagement from './components/UserManagement.jsx'
import BackendSettings from './components/BackendSettings.jsx'
import AIAssistant from './components/AIAssistant.jsx'
import BugPrograms from './components/BugPrograms.jsx'
import SysReptor from './components/SysReptor.jsx'
import ExecutiveDashboard from './components/ExecutiveDashboard.jsx'
import AttackSurfaceMap from './components/AttackSurfaceMap.jsx'
import VulnTimeline from './components/VulnTimeline.jsx'
import Vault from './components/Vault.jsx'
import Notes from './components/Notes.jsx'
import QuickCapture from './components/QuickCapture.jsx'
import OsintGraph from './components/OsintGraph.jsx'
import CommandPalette from './components/CommandPalette.jsx'
import ScanScheduler from './components/ScanScheduler.jsx'
import CollaborativeReport from './components/CollaborativeReport.jsx'
import ReportBuilder from './components/ReportBuilder.jsx'

const NAV_OFFLINE = [
  { id: 'dashboard',  label: 'Dashboard',  icon: LayoutDashboard },
  { id: 'projects',   label: 'Projects',   icon: FolderOpen },
  { id: 'targets',    label: 'Targets',    icon: Target },
  { id: 'findings',   label: 'Findings',   icon: Bug },
  { id: 'checklists', label: 'Checklists', icon: ListChecks },
  { id: 'payloads',   label: 'Payloads',   icon: Zap },
  { id: 'wordlists',  label: 'Wordlists',  icon: List },
  { id: 'tools',      label: 'Tools',      icon: Wrench },
  { id: 'recon',      label: 'Recon',      icon: Terminal },
  { id: 'reports',    label: 'Reports',    icon: FileText },
  { id: 'personas',   label: 'Personas',   icon: Users },
  { id: 'executive',  label: 'Executive',  icon: BarChart2 },
  { id: 'attackmap',  label: 'Attack Map', icon: Network },
  { id: 'timeline',   label: 'Timeline',   icon: Clock },
  { id: 'vault',      label: 'Vault',      icon: KeyRound },
  { id: 'notes',      label: 'Notes',      icon: StickyNote },
  { id: 'osintgraph',   label: 'OSINT Graph',     icon: Share2 },
  { id: 'scheduler',    label: 'Scan Scheduler',  icon: CalendarClock },
  { id: 'collab',         label: 'Co-autoria',       icon: Users },
  { id: 'reportbuilder', label: 'Report Builder',   icon: LayoutDashboard },
]

const NAV_BACKEND = [
  { id: 'autorecon',   label: 'Auto Recon',   icon: Crosshair },
  { id: 'programs',    label: 'Bug Programs', icon: Trophy },
  { id: 'sysreptor',   label: 'SysReptor',    icon: RefreshCw },
  { id: 'system',      label: 'System',       icon: Activity },
  { id: 'blogs',       label: 'Logs',         icon: ScrollText },
  { id: 'monitors',    label: 'Monitors',     icon: Radio },
  { id: 'users',       label: 'Users',        icon: Users, adminOnly: true },
  { id: 'bsettings',   label: 'Settings',     icon: Settings, adminOnly: true },
]

function storedUser() {
  try { return JSON.parse(localStorage.getItem('pa::auth::user') || 'null') } catch { return null }
}

export default function App() {
  const [view, setView] = useLocalStorage('pa::view', 'dashboard')
  const [showSync, setShowSync] = useState(false)
  const [activeProject, setActiveProject] = useLocalStorage('pa::active_project', 'all')
  const [projects] = useLocalStorage('pa::projects', [])
  const [findings] = useLocalStorage('pa::findings', [])

  // Backend state
  const [backendUser, setBackendUser] = useState(storedUser)
  const [backendOnline, setBackendOnline] = useState(false)
  const [backendChecking, setBackendChecking] = useState(true)
  const [showLogin, setShowLogin] = useState(false)
  const [jobReportTarget, setJobReportTarget] = useState(null)
  const [liveLog, setLiveLog] = useState([])
  const [showAI, setShowAI] = useState(false)
  const [showPalette, setShowPalette] = useState(false)

  // ── Backend connection check ─────────────────────────────────────────────
  const checkBackend = useCallback(async () => {
    setBackendChecking(true)
    const base = typeof window !== 'undefined' && window.location.port === '5173'
      ? 'http://localhost:5000' : ''

    // Ping via public health endpoint (no auth required)
    async function ping() {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 3000)
      try {
        const res = await fetch(`${base}/api/health`, { signal: ctrl.signal })
        return res.ok
      } finally {
        clearTimeout(timer)
      }
    }

    try {
      const alive = await ping()
      if (!alive) { setBackendOnline(false); return }

      // Backend is up — now verify token if we have a cached user
      if (backendUser && api.getToken()) {
        try {
          await api.me()
        } catch {
          // Token expired or revoked — clear stale user so login prompt appears
          setBackendUser(null)
          localStorage.removeItem('pa::auth::user')
          api.clearToken()
        }
      }
      setBackendOnline(true)
    } catch {
      setBackendOnline(false)
    } finally {
      setBackendChecking(false)
    }
  }, [backendUser])

  useEffect(() => {
    checkBackend()
    const t = setInterval(checkBackend, 30000)
    return () => clearInterval(t)
  }, [checkBackend])

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    function handleKbd(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setShowPalette(p => !p)
      }
      if (e.key === 'Escape') setShowPalette(false)
    }
    window.addEventListener('keydown', handleKbd)
    return () => window.removeEventListener('keydown', handleKbd)
  }, [])

  // ── Auth handlers ────────────────────────────────────────────────────────
  function handleLogin(user) {
    setBackendUser(user)
    setBackendOnline(true)
    setShowLogin(false)
    if (!NAV_OFFLINE.find(n => n.id === view)) setView('dashboard')
  }

  function handleLogout() {
    api.clearToken()
    localStorage.removeItem('pa::auth::user')
    setBackendUser(null)
    if (NAV_BACKEND.find(n => n.id === view)) setView('dashboard')
  }

  // ── Offline data handlers ────────────────────────────────────────────────
  function handleExport() {
    const dump = exportAllData()
    const ts = new Date().toISOString().replace(/[:.]/g, '-')
    downloadFile(`pentest-arsenal-backup-${ts}.json`, JSON.stringify(dump, null, 2), 'application/json')
  }

  function handleImport(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'))
        const ok = importAllData(parsed)
        if (ok) { alert('Backup importado. A página será recarregada.'); window.location.reload() }
      } catch (err) { alert('Arquivo inválido: ' + err.message) }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  function handleClear() {
    if (confirm('Apagar TODOS os dados locais (alvos, findings, notas)? Esta ação não pode ser desfeita.')) {
      clearAllData()
      window.location.reload()
    }
  }

  // ── Sidebar section label ────────────────────────────────────────────────
  function SidebarLabel({ children }) {
    return (
      <div className="text-[9px] uppercase tracking-widest text-slate-600 font-medium px-1 pb-1.5 pt-0.5 select-none">
        {children}
      </div>
    )
  }

  // ── Nav item renderer ────────────────────────────────────────────────────
  function NavBtn({ item, accent = false }) {
    const Icon = item.icon
    const active = view === item.id
    return (
      <button
        key={item.id}
        onClick={() => setView(item.id)}
        className={
          'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs transition-all ' +
          (active
            ? (accent
              ? 'bg-cyber-accent2/10 text-cyber-accent2 border border-cyber-accent2/25 font-semibold'
              : 'bg-cyber-accent/10 text-cyber-accent border border-cyber-accent/25 font-semibold')
            : 'text-slate-400 hover:bg-white/5 hover:text-slate-200 border border-transparent font-medium')
        }
      >
        <Icon size={14} className="shrink-0" />
        <span>{item.label}</span>
        {active && <div className={`ml-auto w-1 h-1 rounded-full shrink-0 ${accent ? 'bg-cyber-accent2' : 'bg-cyber-accent'}`} />}
      </button>
    )
  }

  // ── Main render ──────────────────────────────────────────────────────────
  return (
    <div className="flex h-screen overflow-hidden">
      {/* ── Sidebar ── */}
      <aside className="w-60 shrink-0 bg-cyber-panel border-r border-cyber-border flex flex-col">

        {/* ── Logo (sticky top) ── */}
        <div className="px-4 py-4 border-b border-cyber-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyber-accent to-cyber-accent2 flex items-center justify-center shadow-lg shrink-0">
              <ShieldCheck size={17} className="text-cyber-bg" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-slate-100 tracking-tight leading-tight">PentestArsenal</div>
              <div className="text-[9px] uppercase tracking-widest text-slate-500 leading-tight">v5.0 · VolkSec</div>
            </div>
          </div>
          <button
            onClick={() => setShowPalette(true)}
            className="mt-2.5 w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-cyber-bg border border-cyber-border text-slate-500 hover:border-cyber-accent/40 hover:text-slate-300 transition-colors text-xs"
          >
            <Search size={12} />
            <span className="flex-1 text-left">Buscar...</span>
            <kbd className="text-[9px] border border-slate-700 rounded px-1 py-0.5">⌘K</kbd>
          </button>
        </div>

        {/* ── Active project strip (sticky top, conditional) ── */}
        {projects.length > 0 && (
          <button
            onClick={() => setView('projects')}
            className="px-4 py-2 border-b border-cyber-border/60 bg-cyber-bg/20 hover:bg-cyber-bg/40 transition-colors shrink-0 text-left group"
          >
            <div className="text-[9px] uppercase tracking-widest text-slate-600 mb-0.5">Projeto ativo</div>
            <div className="flex items-center gap-1.5">
              <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                activeProject === 'all' ? 'bg-slate-500' :
                (projects.find(p => p.id === activeProject)?.color || 'bg-slate-500')
              }`} />
              <span className="text-xs text-slate-300 group-hover:text-cyber-accent transition-colors truncate">
                {activeProject === 'all' ? 'Todos os projetos' : (projects.find(p => p.id === activeProject)?.name || 'Desconhecido')}
              </span>
              <ChevronRight size={11} className="shrink-0 ml-auto text-slate-600 group-hover:text-cyber-accent transition-colors" />
            </div>
          </button>
        )}

        {/* ── Single scrollable body (nav + dados locais) ── */}
        <div className="relative flex-1 min-h-0">
          <div className="h-full overflow-y-auto overscroll-contain scroll-smooth">

            {/* Local section */}
            <div className="px-3 pt-3 pb-1">
              <SidebarLabel>Local</SidebarLabel>
              <div className="space-y-0.5">
                {NAV_OFFLINE.map((item) => <NavBtn key={item.id} item={item} />)}
              </div>
            </div>

            {/* Backend section */}
            <div className="px-3 pt-3 pb-2">
              <div className="flex items-center gap-1.5 mb-2 px-1">
                <div className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                  backendChecking ? 'bg-yellow-500 animate-pulse' :
                  backendOnline   ? 'bg-green-400' : 'bg-slate-600'
                }`} />
                <span className="text-[9px] uppercase tracking-widest text-slate-500 font-medium">Backend</span>
                {backendOnline && backendUser && (
                  <div className="ml-auto flex items-center gap-1 min-w-0">
                    <span className="text-[9px] text-slate-600 truncate max-w-[55px]">{backendUser.username}</span>
                    <span className={`text-[8px] px-1 py-0.5 rounded font-bold uppercase shrink-0 ${
                      backendUser.role === 'admin' ? 'text-purple-400 bg-purple-500/15' :
                      backendUser.role === 'pentester' ? 'text-cyan-400 bg-cyan-500/15' :
                      'text-slate-500 bg-slate-500/15'
                    }`}>{backendUser.role}</span>
                  </div>
                )}
              </div>

              {backendOnline && backendUser ? (
                <div className="space-y-0.5">
                  {NAV_BACKEND
                    .filter(item => !item.adminOnly || backendUser.role === 'admin')
                    .map((item) => <NavBtn key={item.id} item={item} accent />)}
                </div>
              ) : backendOnline && !backendUser ? (
                <button
                  onClick={() => setShowLogin(true)}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs text-cyber-accent2 border border-cyber-accent2/20 hover:bg-cyber-accent2/5 transition-colors"
                >
                  <User size={13} /> Login no Backend
                </button>
              ) : (
                <div className="px-2.5 py-2.5 rounded-md border border-cyber-border bg-cyber-card/30 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <WifiOff size={11} /> <span>Offline</span>
                  </div>
                  <p className="text-[10px] text-slate-600">Execute <code className="text-slate-500">backend/main.py</code></p>
                  <button onClick={checkBackend} className="text-[10px] text-cyber-accent hover:underline">
                    Tentar reconectar
                  </button>
                </div>
              )}
            </div>

            {/* Dados locais — now inside the scroll, below nav */}
            <div className="px-3 pt-3 pb-3 border-t border-cyber-border/60 mt-1 space-y-0.5">
              <SidebarLabel>Dados locais</SidebarLabel>
              <button onClick={handleExport} className="btn-ghost w-full text-xs justify-start gap-2">
                <Download size={13} /> Exportar backup
              </button>
              <label className="btn-ghost w-full text-xs justify-start gap-2 cursor-pointer">
                <Upload size={13} /> Importar backup
                <input type="file" accept="application/json" className="hidden" onChange={handleImport} />
              </label>
              <button
                onClick={() => setShowSync(true)}
                className="btn-ghost w-full text-xs justify-start gap-2 text-cyber-accent/70 hover:text-cyber-accent hover:bg-cyber-accent/5"
              >
                <Cloud size={13} /> Sync — Supabase
              </button>
              <button onClick={handleClear} className="btn-ghost w-full text-xs justify-start gap-2 text-red-400/70 hover:text-red-400 hover:bg-red-500/10">
                <Trash2 size={13} /> Limpar tudo
              </button>
              {backendUser && (
                <button onClick={handleLogout} className="btn-ghost w-full text-xs justify-start gap-2 text-slate-500 hover:text-slate-200 mt-1">
                  <LogOut size={13} /> Logout ({backendUser.username})
                </button>
              )}
            </div>

          </div>

          {/* Bottom scroll-fade indicator */}
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-6 bg-gradient-to-t from-cyber-panel to-transparent" />
        </div>

        {/* ── Footer (sticky bottom) ── */}
        <div className="px-4 py-2.5 border-t border-cyber-border shrink-0 flex items-center gap-1.5 text-[9px] text-slate-600">
          <Github size={11} />
          <span>For authorized testing only</span>
        </div>
      </aside>

      {/* ── Main content ── */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-7xl mx-auto px-6 py-6 fade-in" key={view}>
          {/* Offline modules */}
          {view === 'dashboard'  && <Dashboard onNavigate={setView} />}
          {view === 'projects'   && <Projects activeProject={activeProject} onSelectProject={setActiveProject} />}
          {view === 'targets'    && <Targets />}
          {view === 'findings'   && <Findings activeProject={activeProject} />}
          {view === 'checklists' && <Checklists />}
          {view === 'payloads'   && <Payloads />}
          {view === 'wordlists'  && <Wordlists />}
          {view === 'tools'      && <Tools />}
          {view === 'recon'      && <ReconCommands />}
          {view === 'reports'    && <ReportTemplates />}
          {view === 'personas'   && <Personas />}
          {view === 'executive'  && <ExecutiveDashboard activeProject={activeProject} />}
          {view === 'attackmap'  && <AttackSurfaceMap activeProject={activeProject} />}
          {view === 'timeline'   && <VulnTimeline activeProject={activeProject} />}
          {view === 'vault'      && <Vault />}
          {view === 'notes'      && <Notes />}
          {view === 'osintgraph' && <OsintGraph />}
          {view === 'scheduler'  && <ScanScheduler backendOnline={backendOnline} />}
          {view === 'collab'        && <CollaborativeReport backendOnline={backendOnline} currentUser={backendUser} />}
          {view === 'reportbuilder' && <ReportBuilder />}

          {/* Backend modules — require backend online */}
          {view === 'programs' && (
            backendUser
              ? <BugPrograms />
              : <BackendGate onLogin={() => setShowLogin(true)} />
          )}
          {view === 'sysreptor' && (
            backendUser
              ? <SysReptor />
              : <BackendGate onLogin={() => setShowLogin(true)} />
          )}
          {view === 'autorecon' && (
            backendUser
              ? <AutoRecon
                  user={backendUser}
                  onViewReport={(target) => { setJobReportTarget(target); setView('jobreport') }}
                />
              : <BackendGate onLogin={() => setShowLogin(true)} />
          )}
          {view === 'jobreport' && (
            backendUser
              ? <JobReport
                  target={jobReportTarget}
                  onBack={() => setView('autorecon')}
                  onNavigate={setView}
                />
              : <BackendGate onLogin={() => setShowLogin(true)} />
          )}
          {view === 'system' && (
            backendOnline
              ? <SystemMonitor />
              : <BackendGate onLogin={backendOnline ? undefined : checkBackend} />
          )}
          {view === 'blogs' && (
            backendUser
              ? <LogsView liveLog={liveLog} />
              : <BackendGate onLogin={() => setShowLogin(true)} />
          )}
          {view === 'monitors' && (
            backendUser
              ? <MonitorsView />
              : <BackendGate onLogin={() => setShowLogin(true)} />
          )}
          {view === 'users' && backendUser?.role === 'admin' && (
            <UserManagement currentUser={backendUser} />
          )}
          {view === 'bsettings' && (
            backendUser
              ? <BackendSettings />
              : <BackendGate onLogin={() => setShowLogin(true)} />
          )}
        </div>
      </main>

      {/* AI Assistant floating button (only when backend user logged in) */}
      {backendUser && (
        <>
          <button
            onClick={() => setShowAI(v => !v)}
            title="AI Assistant"
            className={
              'fixed bottom-6 right-6 z-40 w-12 h-12 rounded-full shadow-lg flex items-center justify-center transition-all ' +
              (showAI
                ? 'bg-cyber-accent2 text-cyber-bg scale-95'
                : 'bg-cyber-accent text-cyber-bg hover:scale-110')
            }
          >
            <Sparkles size={20} />
          </button>
          <AIAssistant
            isOpen={showAI}
            onClose={() => setShowAI(false)}
            activeProject={activeProject}
            projects={projects}
            findings={findings}
          />
        </>
      )}

      {/* Quick Capture FAB */}
      <QuickCapture onCreated={() => {}} />

      {/* Command Palette */}
      {showPalette && (
        <CommandPalette
          onNavigate={(v) => { setView(v); setShowPalette(false) }}
          onClose={() => setShowPalette(false)}
        />
      )}

      {/* Modals */}
      {showSync && <SyncModal onClose={() => setShowSync(false)} />}
      {showLogin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-md">
            <button
              onClick={() => setShowLogin(false)}
              className="absolute top-4 right-4 btn-ghost p-1 z-10"
            >✕</button>
            <LoginPage onLogin={handleLogin} />
          </div>
        </div>
      )}
    </div>
  )
}

function BackendGate({ onLogin }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[300px] gap-4 text-center">
      <WifiOff size={40} className="text-slate-600" />
      <div>
        <div className="text-slate-300 font-medium mb-1">Backend necessário</div>
        <p className="text-sm text-slate-500">
          Esta funcionalidade requer o backend Python em execução.<br />
          Execute <code className="text-cyber-accent bg-cyber-card px-1.5 py-0.5 rounded text-xs">python backend/main.py</code> para ativar.
        </p>
      </div>
      {onLogin && (
        <button onClick={onLogin} className="btn-primary text-sm">
          <User size={14} /> Login no Backend
        </button>
      )}
    </div>
  )
}
