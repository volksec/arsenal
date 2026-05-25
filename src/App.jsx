import { useState } from 'react'
import {
  LayoutDashboard, Target, Bug, ListChecks, Zap, Wrench,
  Terminal, FileText, ShieldCheck, Download, Upload, Trash2, Github,
  List, Cloud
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
import SyncModal from './components/SyncModal.jsx'

const NAV = [
  { id: 'dashboard',  label: 'Dashboard',   icon: LayoutDashboard },
  { id: 'targets',    label: 'Targets',     icon: Target },
  { id: 'findings',   label: 'Findings',    icon: Bug },
  { id: 'checklists', label: 'Checklists',  icon: ListChecks },
  { id: 'payloads',   label: 'Payloads',    icon: Zap },
  { id: 'wordlists',  label: 'Wordlists',   icon: List },
  { id: 'tools',      label: 'Tools',       icon: Wrench },
  { id: 'recon',      label: 'Recon',       icon: Terminal },
  { id: 'reports',    label: 'Reports',     icon: FileText }
]

export default function App() {
  const [view, setView] = useLocalStorage('pa::view', 'dashboard')
  const [showSync, setShowSync] = useState(false)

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
        if (ok) {
          alert('Backup importado. A página será recarregada.')
          window.location.reload()
        }
      } catch (err) {
        alert('Arquivo inválido: ' + err.message)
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

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-cyber-panel border-r border-cyber-border flex flex-col">
        <div className="px-5 py-5 border-b border-cyber-border">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyber-accent to-cyber-accent2 flex items-center justify-center shadow-lg">
              <ShieldCheck size={20} className="text-cyber-bg" />
            </div>
            <div>
              <div className="font-semibold text-slate-100 tracking-tight">PentestArsenal</div>
              <div className="text-[10px] uppercase tracking-widest text-slate-500">v1.1 · bug bounty kit</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV.map((item) => {
            const Icon = item.icon
            const active = view === item.id
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={
                  'w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ' +
                  (active
                    ? 'bg-cyber-accent/10 text-cyber-accent border border-cyber-accent/30 shadow-inner'
                    : 'text-slate-400 hover:bg-cyber-card hover:text-slate-200 border border-transparent')
                }
              >
                <Icon size={16} />
                <span className="font-medium">{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="px-3 py-3 border-t border-cyber-border space-y-2">
          <div className="text-[10px] uppercase tracking-widest text-slate-500 px-2 mb-1">Dados locais</div>
          <button onClick={handleExport} className="btn-ghost w-full text-xs justify-start">
            <Download size={14} /> Exportar backup (JSON)
          </button>
          <label className="btn-ghost w-full text-xs justify-start cursor-pointer">
            <Upload size={14} /> Importar backup
            <input type="file" accept="application/json" className="hidden" onChange={handleImport} />
          </label>
          <button
            onClick={() => setShowSync(true)}
            className="btn-ghost w-full text-xs justify-start text-cyber-accent/80 hover:text-cyber-accent hover:bg-cyber-accent/5"
          >
            <Cloud size={14} /> Sync — Supabase
          </button>
          <button onClick={handleClear} className="btn-ghost w-full text-xs justify-start text-red-400 hover:bg-red-500/10">
            <Trash2 size={14} /> Limpar tudo
          </button>
        </div>

        <div className="px-4 py-3 border-t border-cyber-border text-[10px] text-slate-500 flex items-center gap-1">
          <Github size={12} />
          <span>For authorized testing only</span>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-7xl mx-auto px-6 py-6 fade-in" key={view}>
          {view === 'dashboard'  && <Dashboard onNavigate={setView} />}
          {view === 'targets'    && <Targets />}
          {view === 'findings'   && <Findings />}
          {view === 'checklists' && <Checklists />}
          {view === 'payloads'   && <Payloads />}
          {view === 'wordlists'  && <Wordlists />}
          {view === 'tools'      && <Tools />}
          {view === 'recon'      && <ReconCommands />}
          {view === 'reports'    && <ReportTemplates />}
        </div>
      </main>

      {showSync && <SyncModal onClose={() => setShowSync(false)} />}
    </div>
  )
}
