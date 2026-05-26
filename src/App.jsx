import { useState, useEffect, useCallback } from 'react'
import {
  LayoutDashboard, Target, Bug, ListChecks, Zap, Wrench,
  Terminal, FileText, ShieldCheck, Download, Upload, Trash2, Github,
  List, Cloud, Crosshair, Activity, ScrollText, Radio, Users, Settings,
  LogOut, User, Wifi, WifiOff, ChevronRight, Sparkles, Trophy, RefreshCw, FolderOpen, BarChart2, Network, Clock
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
]

const NAV_BACKEND = [
  { id: 'autorecon',   label: 'Auto Recon',   icon: Crosshair },
  { id: 'programs',    label: 'Bug Programs', icon: Trophy },
  { id: 'sysreptor',   label: 'SysReptor',    icon: RefreshCw },
  { id: 'system',      label: 'System',       icon: Activity },
  { id: 'blogs',       label: 'Logs',         icon: ScrollText },
  { id: 'monitors',    label: 'Monitors',     icon: Radio },
  { id: 'users',       label: 'Users',        icon: Users, adminOnly: true },
  { id: 'bsettings',   label: 'Settings',     icon: Settings },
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
    // Recheck every 30s
    const t = setInterval(checkBackend, 30000)
    return () => clearInterval(t)
  }, [checkBackend])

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

  // ── Nav item renderer ────────────────────────────────────────────────────
  function NavBtn({ item, accent = false }) {
    const Icon = item.icon
    const active = view === item.id
    return (
      <button
        key={item.id}
        onClick={() => setView(item.id)}
        className={
          'w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ' +
          (active
            ? (accent
              ? 'bg-cyber-accent2/10 text-cyber-accent2 border border-cyber-accent2/30 shadow-inner'
              : 'bg-cyber-accent/10 text-cyber-accent border border-cyber-accent/30 shadow-inner')
            : 'text-slate-400 hover:bg-cyber-card hover:text-slate-200 border border-transparent')
        }
      >
        <Icon size={16} />
        <span className="font-medium">{item.label}</span>
      </button>
    )
  }

  // ── Main render ──────────────────────────────────────────────────────────
  return (
    <div className="flex h-screen overflow-hidden">
      {/* ── Sidebar ── */}
      <aside className="w-64 shrink-0 bg-cyber-panel border-r border-cyber-border flex flex-col">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-cyber-border">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyber-accent to-cyber-accent2 flex items-center justify-center shadow-lg">
              <ShieldCheck size={20} className="text-cyber-bg" />
            </div>
            <div>
              <div className="font-semibold text-slate-100 tracking-tight">PentestArsenal</div>
              <div className="text-[10px] uppercase tracking-widest text-slate-500">v3.0 · by VolkSec for Hackers</div>
            </div>
          </div>
        </div>

        {/* Active project indicator */}
        {projects.length > 0 && (
          <div className="px-3 py-2 border-b border-cyber-border bg-cyber-bg/30">
            <div className="text-[10px] uppercase tracking-widest text-slate-600 mb-1">Projeto ativo</div>
            <button
              onClick={() => setView('projects')}
              className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-cyber-accent transition-colors w-full text-left"
            >
              <div className={`w-2 h-2 rounded-full shrink-0 ${
                activeProject === 'all' ? 'bg-slate-500' :
                (projects.find(p => p.id === activeProject)?.color || 'bg-slate-500')
              }`} />
              <span className="truncate">
                {activeProject === 'all' ? 'Todos' : (projects.find(p => p.id === activeProject)?.name || 'Desconhecido')}
              </span>
            </button>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          {/* Offline modules */}
          <div className="text-[10px] uppercase tracking-widest text-slate-600 px-2 pb-1.5 pt-1">Local</div>
          {NAV_OFFLINE.map((item) => <NavBtn key={item.id} item={item} />)}

          {/* Backend modules */}
          <div className="pt-3 pb-1.5">
            <div className="flex items-center gap-1.5 px-2">
              <div className={`w-1.5 h-1.5 rounded-full ${
                backendChecking ? 'bg-yellow-500 animate-pulse' :
                backendOnline   ? 'bg-green-500' : 'bg-slate-600'
              }`} />
              <div className="text-[10px] uppercase tracking-widest text-slate-600">Backend</div>
              {backendOnline && backendUser && (
                <span className="ml-auto text-[10px] text-slate-500 truncate max-w-[80px]">{backendUser.username}</span>
              )}
            </div>
          </div>

          {backendOnline && backendUser ? (
            NAV_BACKEND
              .filter(item => !item.adminOnly || backendUser.role === 'admin')
              .map((item) => <NavBtn key={item.id} item={item} accent />)
          ) : backendOnline && !backendUser ? (
            <button
              onClick={() => setShowLogin(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs text-cyber-accent2 border border-cyber-accent2/20 hover:bg-cyber-accent2/5 transition-colors"
            >
              <User size={14} /> Login no Backend
            </button>
          ) : (
            <div className="px-2 py-2 rounded-md border border-cyber-border bg-cyber-card/30">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <WifiOff size={12} /> Offline
              </div>
              <p className="text-[10px] text-slate-600 mb-2">Execute <code className="text-slate-500">backend/main.py</code></p>
              <button onClick={checkBackend} className="text-[10px] text-cyber-accent hover:underline">
                Tentar reconectar
              </button>
            </div>
          )}
        </nav>

        {/* Bottom section */}
        <div className="px-3 py-3 border-t border-cyber-border space-y-1">
          <div className="text-[10px] uppercase tracking-widest text-slate-600 px-2 mb-1.5">Dados locais</div>
          <button onClick={handleExport} className="btn-ghost w-full text-xs justify-start">
            <Download size={14} /> Exportar backup (JSON)
          </button>
          <label className="btn-ghost w-full text-xs justify-start cursor-pointer">
            <Upload size={14} /> Importar backup
            <input type="file" accept="application/json" className="hidden" onChange={handleImport} />
          </label>
          <button
            onClick={() => setShowSync(true)}
            className="btn-ghost w-full text-xs justify-start text-cyber-accent/70 hover:text-cyber-accent hover:bg-cyber-accent/5"
          >
            <Cloud size={14} /> Sync — Supabase
          </button>
          <button onClick={handleClear} className="btn-ghost w-full text-xs justify-start text-red-400/70 hover:text-red-400 hover:bg-red-500/10">
            <Trash2 size={14} /> Limpar tudo
          </button>

          {backendUser && (
            <button onClick={handleLogout} className="btn-ghost w-full text-xs justify-start text-slate-400 hover:text-slate-200">
              <LogOut size={14} /> Logout ({backendUser.username})
            </button>
          )}
        </div>

        <div className="px-4 py-3 border-t border-cyber-border text-[10px] text-slate-600 flex items-center gap-1">
          <Github size={12} />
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
