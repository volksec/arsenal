import { useEffect, useState } from 'react'
import {
  LayoutDashboard, Target, Bug, ListChecks, Zap, Wrench,
  Terminal, FileText, ShieldCheck, Download, Upload, Trash2, Github,
  List, Users, Trophy, ChevronRight, FolderOpen, BarChart2, Clock,
  KeyRound, StickyNote, Share2, Search,
} from 'lucide-react'
import { useLocalStorage, exportAllData, importAllData, clearAllData } from './hooks/useLocalStorage.js'
import { downloadFile } from './lib/utils.js'

import Dashboard from './components/Dashboard.jsx'
import Targets from './components/Targets.jsx'
import Findings from './components/Findings.jsx'
import Checklists from './components/Checklists.jsx'
import Payloads from './components/Payloads.jsx'
import Tools from './components/Tools.jsx'
import ReconCommands from './components/ReconCommands.jsx'
import ReportTemplates from './components/ReportTemplates.jsx'
import Wordlists from './components/Wordlists.jsx'
import Personas from './components/Personas.jsx'
import Projects from './components/Projects.jsx'
import ExecutiveDashboard from './components/ExecutiveDashboard.jsx'
import VulnTimeline from './components/VulnTimeline.jsx'
import Vault from './components/Vault.jsx'
import Notes from './components/Notes.jsx'
import OsintGraph from './components/OsintGraph.jsx'
import CommandPalette from './components/CommandPalette.jsx'
import ReportBuilder from './components/ReportBuilder.jsx'
import QuickCapture from './components/QuickCapture.jsx'

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: FolderOpen },
  { id: 'targets', label: 'Targets', icon: Target },
  { id: 'findings', label: 'Findings', icon: Bug },
  { id: 'checklists', label: 'Checklists', icon: ListChecks },
  { id: 'payloads', label: 'Payloads', icon: Zap },
  { id: 'wordlists', label: 'Wordlists', icon: List },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'recon', label: 'Recon Commands', icon: Terminal },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'personas', label: 'Personas', icon: Users },
  { id: 'executive', label: 'Executive', icon: BarChart2 },
  { id: 'timeline', label: 'Timeline', icon: Clock },
  { id: 'vault', label: 'Vault', icon: KeyRound },
  { id: 'notes', label: 'Notes', icon: StickyNote },
  { id: 'osintgraph', label: 'OSINT Graph', icon: Share2 },
  { id: 'reportbuilder', label: 'Report Builder', icon: LayoutDashboard },
]

export default function App() {
  const [view, setView] = useLocalStorage('pa::view', 'dashboard')
  const [activeProject, setActiveProject] = useLocalStorage('pa::active_project', 'all')
  const [projects] = useLocalStorage('pa::projects', [])
  const [showPalette, setShowPalette] = useState(false)

  useEffect(() => {
    if (!NAV.some((item) => item.id === view)) setView('dashboard')
  }, [view, setView])

  useEffect(() => {
    function handleKbd(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setShowPalette((open) => !open)
      }
      if (e.key === 'Escape') setShowPalette(false)
    }
    window.addEventListener('keydown', handleKbd)
    return () => window.removeEventListener('keydown', handleKbd)
  }, [])

  function handleExport() {
    const dump = exportAllData()
    const ts = new Date().toISOString().replace(/[:.]/g, '-')
    downloadFile(`pentest-arsenal-backup-${ts}.json`, JSON.stringify(dump, null, 2), 'application/json')
  }

  function handleImport(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(String(event.target?.result || '{}'))
        if (importAllData(parsed)) {
          alert('Backup importado. A página será recarregada.')
          window.location.reload()
        }
      } catch (error) {
        alert('Arquivo inválido: ' + error.message)
      }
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

  function SidebarLabel({ children }) {
    return (
      <div className="text-[9px] uppercase tracking-widest text-slate-600 font-medium px-1 pb-1.5 pt-0.5 select-none">
        {children}
      </div>
    )
  }

  function NavBtn({ item }) {
    const Icon = item.icon
    const active = view === item.id
    return (
      <button
        key={item.id}
        onClick={() => setView(item.id)}
        className={
          'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs transition-all ' +
          (active
            ? 'bg-cyber-accent/10 text-cyber-accent border border-cyber-accent/25 font-semibold'
            : 'text-slate-400 hover:bg-white/5 hover:text-slate-200 border border-transparent font-medium')
        }
      >
        <Icon size={14} className="shrink-0" />
        <span>{item.label}</span>
        {active && <div className="ml-auto w-1 h-1 rounded-full shrink-0 bg-cyber-accent" />}
      </button>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="w-60 shrink-0 bg-cyber-panel border-r border-cyber-border flex flex-col">
        <div className="px-4 py-4 border-b border-cyber-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyber-accent to-cyber-accent2 flex items-center justify-center shadow-lg shrink-0">
              <ShieldCheck size={17} className="text-cyber-bg" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-slate-100 tracking-tight leading-tight">PentestArsenal</div>
              <div className="text-[9px] uppercase tracking-widest text-slate-500 leading-tight">v5.0 · local</div>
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

        {projects.length > 0 && (
          <button
            onClick={() => setView('projects')}
            className="px-4 py-2 border-b border-cyber-border/60 bg-cyber-bg/20 hover:bg-cyber-bg/40 transition-colors shrink-0 text-left group"
          >
            <div className="text-[9px] uppercase tracking-widest text-slate-600 mb-0.5">Projeto ativo</div>
            <div className="flex items-center gap-1.5">
              <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeProject === 'all' ? 'bg-slate-500' : (projects.find((p) => p.id === activeProject)?.color || 'bg-slate-500')}`} />
              <span className="text-xs text-slate-300 group-hover:text-cyber-accent transition-colors truncate">
                {activeProject === 'all' ? 'Todos os projetos' : (projects.find((p) => p.id === activeProject)?.name || 'Desconhecido')}
              </span>
              <ChevronRight size={11} className="shrink-0 ml-auto text-slate-600 group-hover:text-cyber-accent" />
            </div>
          </button>
        )}

        <div className="relative flex-1 min-h-0">
          <div className="h-full overflow-y-auto overscroll-contain scroll-smooth">
            <div className="px-3 pt-3 pb-1">
              <SidebarLabel>Local</SidebarLabel>
              <div className="space-y-0.5">
                {NAV.map((item) => <NavBtn key={item.id} item={item} />)}
              </div>
            </div>

            <div className="px-3 pt-3 pb-3 border-t border-cyber-border/60 mt-1 space-y-0.5">
              <SidebarLabel>Dados locais</SidebarLabel>
              <button onClick={handleExport} className="btn-ghost w-full text-xs justify-start gap-2">
                <Download size={13} /> Exportar backup
              </button>
              <label className="btn-ghost w-full text-xs justify-start gap-2 cursor-pointer">
                <Upload size={13} /> Importar backup
                <input type="file" accept="application/json" className="hidden" onChange={handleImport} />
              </label>
              <button onClick={handleClear} className="btn-ghost w-full text-xs justify-start gap-2 text-red-400/70 hover:text-red-400 hover:bg-red-500/10">
                <Trash2 size={13} /> Limpar tudo
              </button>
            </div>
          </div>
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-6 bg-gradient-to-t from-cyber-panel to-transparent" />
        </div>

        <div className="px-4 py-2.5 border-t border-cyber-border shrink-0 flex items-center gap-1.5 text-[9px] text-slate-600">
          <Github size={11} />
          <span>Local · authorized testing only</span>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <div className="max-w-7xl mx-auto px-6 py-6 fade-in" key={view}>
          {view === 'dashboard' && <Dashboard onNavigate={setView} />}
          {view === 'projects' && <Projects activeProject={activeProject} onSelectProject={setActiveProject} />}
          {view === 'targets' && <Targets />}
          {view === 'findings' && <Findings activeProject={activeProject} />}
          {view === 'checklists' && <Checklists />}
          {view === 'payloads' && <Payloads />}
          {view === 'wordlists' && <Wordlists />}
          {view === 'tools' && <Tools />}
          {view === 'recon' && <ReconCommands />}
          {view === 'reports' && <ReportTemplates />}
          {view === 'personas' && <Personas />}
          {view === 'executive' && <ExecutiveDashboard activeProject={activeProject} />}
          {view === 'timeline' && <VulnTimeline activeProject={activeProject} />}
          {view === 'vault' && <Vault />}
          {view === 'notes' && <Notes />}
          {view === 'osintgraph' && <OsintGraph />}
          {view === 'reportbuilder' && <ReportBuilder />}
        </div>
      </main>

      <QuickCapture onCreated={() => {}} />
      {showPalette && (
        <CommandPalette onNavigate={(nextView) => { setView(nextView); setShowPalette(false) }} onClose={() => setShowPalette(false)} />
      )}
    </div>
  )
}
