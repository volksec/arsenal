import { useState } from 'react'
import { Sparkles, Loader2, Download, Copy, Check, Trash2 } from 'lucide-react'
import { api } from '../../lib/api.js'

const PRESETS = [
  { label: 'Admin paths', prompt: 'Generate a wordlist of common admin panel paths for web applications (e.g. /admin, /dashboard, /manage, etc.) — one per line, no comments, 80 entries' },
  { label: 'API endpoints', prompt: 'Generate a wordlist of common REST API endpoint names (e.g. users, auth, login, token, etc.) — one per line, no duplicates, 80 entries' },
  { label: 'Backup files', prompt: 'Generate a wordlist of common backup and config file names (e.g. backup.sql, config.bak, .env.bak) — one per line, 60 entries' },
  { label: 'S3 bucket names', prompt: 'Generate a wordlist of common S3-style bucket name patterns (e.g. company-backup, dev-assets, staging-uploads) — one per line, 60 entries' },
  { label: 'Subdomains', prompt: 'Generate a wordlist of common subdomain names (e.g. api, dev, staging, mail, vpn, etc.) — one per line, 80 entries' },
  { label: 'Parameter names', prompt: 'Generate a wordlist of common HTTP GET/POST parameter names used in web apps (e.g. id, user_id, token, redirect, etc.) — one per line, 80 entries' },
]

export default function WordlistGenerator() {
  const [prompt, setPrompt] = useState('')
  const [context, setContext] = useState('')
  const [loading, setLoading] = useState(false)
  const [words, setWords] = useState([])
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function generate() {
    if (!prompt.trim()) return
    setLoading(true)
    setError('')
    setWords([])
    try {
      const fullPrompt = context
        ? `Context: ${context}\n\n${prompt}`
        : prompt
      const data = await api.aiChat([
        {
          role: 'user',
          content: `You are a penetration tester generating wordlists. ${fullPrompt}. Output ONLY the words/paths, one per line. No explanations, no numbering, no comments, no markdown. Start immediately with the first word.`,
        },
      ])
      const lines = (data.response || data.content || '')
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean)
        .filter(l => !l.startsWith('#') && !l.startsWith('//'))
      setWords(lines)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function copyAll() {
    navigator.clipboard.writeText(words.join('\n')).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  function download() {
    const blob = new Blob([words.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'wordlist.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  function removeWord(idx) {
    setWords(w => w.filter((_, i) => i !== idx))
  }

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-3">
        {/* Presets */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-slate-500">Presets:</span>
          {PRESETS.map(p => (
            <button
              key={p.label}
              onClick={() => setPrompt(p.prompt)}
              className="text-xs px-2 py-0.5 rounded border border-cyber-border text-slate-400 hover:text-cyber-accent hover:border-cyber-accent/40 transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Context */}
        <div>
          <label className="text-xs text-slate-400 block mb-1">Context (optional — target, tech stack, scope)</label>
          <input
            className="input w-full text-sm"
            placeholder="e.g. Laravel app on AWS, target is a fintech company"
            value={context}
            onChange={e => setContext(e.target.value)}
          />
        </div>

        {/* Prompt */}
        <div>
          <label className="text-xs text-slate-400 block mb-1">Prompt</label>
          <textarea
            className="input w-full text-sm resize-none min-h-[80px]"
            placeholder="Describe what kind of wordlist you need..."
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
          />
        </div>

        <button
          onClick={generate}
          disabled={loading || !prompt.trim()}
          className="btn-primary flex items-center gap-2 disabled:opacity-50"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          {loading ? 'Gerando…' : 'Gerar Wordlist'}
        </button>
      </div>

      {error && (
        <div className="card p-3 border-red-500/30 bg-red-500/5 text-red-400 text-sm">{error}</div>
      )}

      {words.length > 0 && (
        <div className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">{words.length} palavras geradas</span>
            <div className="flex items-center gap-2">
              <button onClick={copyAll} className="btn-ghost text-xs py-1 px-2 flex items-center gap-1">
                {copied ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                {copied ? 'Copiado' : 'Copiar tudo'}
              </button>
              <button onClick={download} className="btn-ghost text-xs py-1 px-2 flex items-center gap-1">
                <Download size={11} /> Download .txt
              </button>
            </div>
          </div>
          <div className="font-mono text-xs bg-cyber-panel/50 rounded p-3 max-h-96 overflow-auto space-y-0.5">
            {words.map((w, i) => (
              <div key={i} className="flex items-center justify-between group hover:bg-cyber-panel rounded px-1">
                <span className="text-slate-300 break-all">{w}</span>
                <button
                  onClick={() => removeWord(i)}
                  className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition-all ml-2 shrink-0"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
