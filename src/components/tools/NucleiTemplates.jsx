import { useState, useEffect, useRef } from 'react'
import { Upload, Trash2, Eye, X, Loader2, FileCode, RefreshCw, Check } from 'lucide-react'
import { api } from '../../lib/api.js'

export default function NucleiTemplates() {
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [preview, setPreview] = useState(null)
  const fileRef = useRef(null)

  async function load() {
    setLoading(true); setError('')
    try {
      const data = await api.getNucleiTemplates()
      setTemplates(data || [])
    } catch (err) {
      setError(err.message)
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  function flash(msg) {
    setSuccess(msg)
    setTimeout(() => setSuccess(''), 2500)
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setUploading(true); setError('')
    try {
      await api.uploadNucleiTemplate(file)
      flash(`Template "${file.name}" enviado.`)
      await load()
    } catch (err) { setError(err.message) }
    finally { setUploading(false) }
  }

  async function handleDelete(name) {
    if (!confirm(`Remover template "${name}"?`)) return
    try {
      await api.deleteNucleiTemplate(name)
      flash('Template removido.')
      setTemplates(prev => prev.filter(t => t.name !== name))
      if (preview?.name === name) setPreview(null)
    } catch (err) { setError(err.message) }
  }

  async function handlePreview(name) {
    try {
      const data = await api.getNucleiTemplateContent(name)
      setPreview(data)
    } catch (err) { setError(err.message) }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-200">Custom Nuclei Templates</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Faça upload de templates <code className="font-mono text-cyber-accent/80">.yaml</code> personalizados para usar nos scans.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} disabled={loading} className="btn-ghost p-1.5" title="Refresh">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="btn-primary text-sm flex items-center gap-1.5 py-1.5"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Upload Template
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".yaml,.yml"
            className="hidden"
            onChange={handleUpload}
          />
        </div>
      </div>

      {error && (
        <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
          {error}
        </div>
      )}
      {success && (
        <div className="text-xs text-green-400 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5" /> {success}
        </div>
      )}

      {templates.length === 0 && !loading && (
        <div className="text-center py-12 text-slate-600">
          <FileCode className="w-10 h-10 mx-auto mb-2 opacity-20" />
          <p className="text-sm">Nenhum template custom. Faça upload de um arquivo .yaml.</p>
          <p className="text-xs mt-1">
            Templates devem ter os campos <code className="font-mono">id:</code> e <code className="font-mono">info:</code> válidos.
          </p>
        </div>
      )}

      {templates.length > 0 && (
        <div className="border border-cyber-border/40 rounded-lg overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-cyber-panel/50">
              <tr>
                <th className="text-left px-3 py-2 text-slate-500 font-medium">Nome</th>
                <th className="text-right px-3 py-2 text-slate-500 font-medium">Tamanho</th>
                <th className="px-3 py-2 text-slate-500 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {templates.map(t => (
                <tr key={t.name} className="border-t border-cyber-border/30 hover:bg-cyber-panel/20">
                  <td className="px-3 py-2 font-mono text-slate-300 flex items-center gap-1.5">
                    <FileCode className="w-3.5 h-3.5 text-cyber-accent/70 shrink-0" />
                    {t.name}
                  </td>
                  <td className="px-3 py-2 text-slate-500 text-right font-mono">
                    {(t.size_bytes / 1024).toFixed(1)} KB
                  </td>
                  <td className="px-3 py-2 text-right space-x-2">
                    <button
                      onClick={() => handlePreview(t.name)}
                      className="text-slate-500 hover:text-cyber-accent transition-colors"
                      title="Preview"
                    >
                      <Eye className="w-3.5 h-3.5 inline" />
                    </button>
                    <button
                      onClick={() => handleDelete(t.name)}
                      className="text-slate-500 hover:text-red-400 transition-colors"
                      title="Remover"
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Preview modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="card border border-cyber-border w-full max-w-2xl max-h-[80vh] flex flex-col p-0 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-cyber-border bg-cyber-panel">
              <span className="text-sm font-mono text-slate-300">{preview.name}</span>
              <button onClick={() => setPreview(null)} className="btn-ghost p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="flex-1 overflow-y-auto p-4 text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed">
              {preview.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}
