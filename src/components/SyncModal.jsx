import { useState } from 'react'
import { Cloud, Upload, Download, X, CheckCircle, AlertTriangle, Database } from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { pushToSupabase, pullFromSupabase, SETUP_SQL } from '../lib/sync.js'
import { copyToClipboard } from '../lib/utils.js'

export default function SyncModal({ onClose }) {
  const [cfg, setCfg] = useLocalStorage('pa::sync::config', { url: '', key: '' })
  const [url, setUrl] = useState(cfg.url)
  const [key, setKey] = useState(cfg.key)
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(false)
  const [copiedSql, setCopiedSql] = useState(false)

  function save() {
    setCfg({ url: url.trim(), key: key.trim() })
    setStatus({ ok: true, msg: 'Configuração salva localmente.' })
  }

  async function push() {
    if (!cfg.url || !cfg.key) { setStatus({ ok: false, msg: 'Salve a configuração primeiro.' }); return }
    setLoading(true); setStatus(null)
    try {
      const n = await pushToSupabase(cfg.url, cfg.key)
      setStatus({ ok: true, msg: `${n} registros enviados ao Supabase.` })
    } catch (e) { setStatus({ ok: false, msg: e.message }) }
    finally { setLoading(false) }
  }

  async function pull() {
    if (!cfg.url || !cfg.key) { setStatus({ ok: false, msg: 'Salve a configuração primeiro.' }); return }
    if (!confirm('Isso substituirá todos os dados locais pelos dados do Supabase. Confirmar?')) return
    setLoading(true); setStatus(null)
    try {
      await pullFromSupabase(cfg.url, cfg.key)
      setStatus({ ok: true, msg: 'Dados importados. Recarregando...' })
      setTimeout(() => window.location.reload(), 1500)
    } catch (e) { setStatus({ ok: false, msg: e.message }) }
    finally { setLoading(false) }
  }

  async function copySql() {
    await copyToClipboard(SETUP_SQL)
    setCopiedSql(true)
    setTimeout(() => setCopiedSql(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-cyber-panel border border-cyber-border rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-cyber-border shrink-0">
          <div className="flex items-center gap-2">
            <Cloud size={17} className="text-cyber-accent" />
            <span className="font-semibold text-slate-100 text-sm">Sync — Supabase</span>
          </div>
          <button onClick={onClose} className="btn-ghost p-1 hover:text-red-400"><X size={16} /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <p className="text-xs text-slate-400 leading-relaxed">
            Sincronize com seu próprio projeto Supabase. Os dados ficam na{' '}
            <strong className="text-slate-300">sua conta</strong> — nenhum servidor intermediário.
          </p>

          <div>
            <label className="label">Project URL</label>
            <input
              className="input font-mono text-xs"
              placeholder="https://xxxxxxxx.supabase.co"
              value={url}
              onChange={e => setUrl(e.target.value)}
            />
          </div>

          <div>
            <label className="label">Anon Key (public)</label>
            <input
              className="input font-mono text-xs"
              type="password"
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              value={key}
              onChange={e => setKey(e.target.value)}
            />
            <p className="text-[10px] text-slate-500 mt-1">
              Encontre em Settings → API no painel Supabase.
            </p>
          </div>

          <button onClick={save} className="btn-primary text-xs w-full">Salvar configuração</button>

          <div className="grid grid-cols-2 gap-2 border-t border-cyber-border pt-3">
            <button
              onClick={push}
              disabled={loading}
              className="btn-secondary text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Upload size={13} />
              {loading ? 'Aguarde...' : 'Push → Supabase'}
            </button>
            <button
              onClick={pull}
              disabled={loading}
              className="btn-ghost text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Download size={13} />
              {loading ? 'Aguarde...' : 'Pull ← Supabase'}
            </button>
          </div>

          {status && (
            <div className={`flex items-center gap-2 text-xs p-3 rounded-md border ${
              status.ok
                ? 'bg-green-900/20 text-green-400 border-green-700/30'
                : 'bg-red-900/20 text-red-400 border-red-700/30'
            }`}>
              {status.ok ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
              <span>{status.msg}</span>
            </div>
          )}

          <details>
            <summary className="text-xs text-slate-400 cursor-pointer hover:text-slate-200 flex items-center gap-1.5 select-none">
              <Database size={12} />
              Setup SQL (execute no painel Supabase)
            </summary>
            <div className="mt-2 relative">
              <pre className="bg-cyber-card border border-cyber-border rounded p-3 text-[10px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
                {SETUP_SQL}
              </pre>
              <button
                onClick={copySql}
                className="absolute top-2 right-2 btn-ghost text-[10px] px-2 py-0.5"
              >
                {copiedSql ? '✓ Copiado' : 'Copiar'}
              </button>
            </div>
          </details>
        </div>
      </div>
    </div>
  )
}
