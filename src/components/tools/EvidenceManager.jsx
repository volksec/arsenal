import { useState, useRef, useCallback } from 'react'
import { Images, Upload, Clipboard, Trash2, X, ZoomIn, Tag, Link2 } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'

function newEvidence(dataUrl, filename) {
  return {
    id: crypto.randomUUID(),
    dataUrl,
    filename: filename || `screenshot-${Date.now()}`,
    caption: '',
    tags: [],
    findingId: '',
    createdAt: new Date().toISOString(),
  }
}

export default function EvidenceManager() {
  const [evidence, setEvidence] = useLocalStorage('pa::evidence', [])
  const [findings] = useLocalStorage('pa::findings', [])
  const [selected, setSelected] = useState(null)
  const [lightbox, setLightbox] = useState(null)
  const [tagInput, setTagInput] = useState('')
  const [filterFinding, setFilterFinding] = useState('')
  const [filterTag, setFilterTag] = useState('')
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef()

  const allTags = [...new Set(evidence.flatMap(e => e.tags))]

  const filtered = evidence.filter(e => {
    if (filterFinding && e.findingId !== filterFinding) return false
    if (filterTag && !e.tags.includes(filterTag)) return false
    return true
  })

  const processFile = useCallback((file) => {
    if (!file || !file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      const item = newEvidence(ev.target.result, file.name)
      setEvidence(prev => [...prev, item])
      setSelected(item.id)
    }
    reader.readAsDataURL(file)
  }, [setEvidence])

  const handleFileChange = (e) => {
    Array.from(e.target.files).forEach(processFile)
    e.target.value = ''
  }

  const handlePaste = useCallback(async () => {
    try {
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const imageType = item.types.find(t => t.startsWith('image/'))
        if (imageType) {
          const blob = await item.getType(imageType)
          const file = new File([blob], `paste-${Date.now()}.png`, { type: imageType })
          processFile(file)
          return
        }
      }
      alert('No image found in clipboard.')
    } catch {
      alert('Clipboard access denied. Try Ctrl+V into a focused area, or use file upload.')
    }
  }, [processFile])

  const handleDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    Array.from(e.dataTransfer.files).forEach(processFile)
  }

  const handleUpdate = (field, value) => {
    setEvidence(evidence.map(e => e.id === selected ? { ...e, [field]: value } : e))
  }

  const handleAddTag = () => {
    const tag = tagInput.trim()
    if (!tag) return
    const ev = evidence.find(e => e.id === selected)
    if (ev && !ev.tags.includes(tag)) {
      handleUpdate('tags', [...ev.tags, tag])
    }
    setTagInput('')
  }

  const handleRemoveTag = (tag) => {
    const ev = evidence.find(e => e.id === selected)
    if (ev) handleUpdate('tags', ev.tags.filter(t => t !== tag))
  }

  const handleDelete = (id) => {
    setEvidence(evidence.filter(e => e.id !== id))
    if (selected === id) setSelected(null)
  }

  const selectedEvidence = evidence.find(e => e.id === selected)

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Images size={18} className="text-cyber-accent" />
            <h2 className="text-sm font-semibold text-slate-200">Evidence Manager</h2>
            <span className="text-[10px] text-slate-500">{evidence.length} items</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handlePaste}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-cyber-border rounded-md text-slate-300 hover:border-cyber-accent/50 transition-colors"
            >
              <Clipboard size={12} />
              Paste
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Upload size={12} />
              Upload
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
          </div>
        </div>

        <div
          onDrop={handleDrop}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          className={`border-2 border-dashed rounded-lg mb-4 transition-colors text-center py-4 text-xs ${
            dragging
              ? 'border-cyber-accent bg-cyber-accent/5 text-cyber-accent'
              : 'border-cyber-border/50 text-slate-600'
          }`}
        >
          Drop images here, paste from clipboard, or use Upload
        </div>

        {(allTags.length > 0 || findings.length > 0) && (
          <div className="flex flex-wrap gap-2 mb-4">
            {findings.length > 0 && (
              <select
                value={filterFinding}
                onChange={e => setFilterFinding(e.target.value)}
                className="bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-[10px] text-slate-300"
              >
                <option value="">All findings</option>
                {findings.map(f => <option key={f.id} value={f.id}>{f.title}</option>)}
              </select>
            )}
            {allTags.length > 0 && (
              <select
                value={filterTag}
                onChange={e => setFilterTag(e.target.value)}
                className="bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-[10px] text-slate-300"
              >
                <option value="">All tags</option>
                {allTags.map(t => <option key={t}>{t}</option>)}
              </select>
            )}
            {(filterFinding || filterTag) && (
              <button
                onClick={() => { setFilterFinding(''); setFilterTag('') }}
                className="text-[10px] text-slate-500 hover:text-slate-300 transition-colors"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm">
            {evidence.length === 0
              ? 'No evidence yet. Upload screenshots or paste from clipboard.'
              : 'No evidence matches the current filters.'}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {filtered.map(e => (
              <div
                key={e.id}
                onClick={() => setSelected(e.id === selected ? null : e.id)}
                className={`relative group rounded-lg border overflow-hidden cursor-pointer transition-all ${
                  selected === e.id
                    ? 'border-cyber-accent ring-1 ring-cyber-accent/30'
                    : 'border-cyber-border hover:border-cyber-accent/40'
                }`}
              >
                <img
                  src={e.dataUrl}
                  alt={e.filename}
                  className="w-full h-28 object-cover bg-cyber-panel"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                  <button
                    onClick={(ev) => { ev.stopPropagation(); setLightbox(e) }}
                    className="bg-black/60 rounded-full p-1.5 text-white hover:bg-black/80 transition-colors"
                  >
                    <ZoomIn size={13} />
                  </button>
                  <button
                    onClick={(ev) => { ev.stopPropagation(); handleDelete(e.id) }}
                    className="bg-black/60 rounded-full p-1.5 text-red-400 hover:bg-black/80 transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                {e.tags.length > 0 && (
                  <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-1.5 py-0.5 flex flex-wrap gap-0.5">
                    {e.tags.slice(0, 2).map(t => (
                      <span key={t} className="text-[9px] bg-cyber-accent/20 text-cyber-accent px-1 rounded">
                        {t}
                      </span>
                    ))}
                    {e.tags.length > 2 && (
                      <span className="text-[9px] text-slate-400">+{e.tags.length - 2}</span>
                    )}
                  </div>
                )}
                {e.findingId && (
                  <div className="absolute top-1 right-1">
                    <span className="bg-cyber-accent/80 rounded-full p-0.5 block">
                      <Link2 size={9} className="text-cyber-bg" />
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedEvidence && (
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">Evidence Details</h3>
            <button onClick={() => setSelected(null)} className="text-slate-500 hover:text-slate-300">
              <X size={14} />
            </button>
          </div>

          <div className="rounded-lg overflow-hidden border border-cyber-border bg-cyber-panel">
            <img
              src={selectedEvidence.dataUrl}
              alt={selectedEvidence.filename}
              className="w-full max-h-64 object-contain cursor-zoom-in"
              onClick={() => setLightbox(selectedEvidence)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Filename</label>
              <input
                value={selectedEvidence.filename}
                onChange={e => handleUpdate('filename', e.target.value)}
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Link to Finding</label>
              <select
                value={selectedEvidence.findingId}
                onChange={e => handleUpdate('findingId', e.target.value)}
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="">— None —</option>
                {findings.map(f => <option key={f.id} value={f.id}>{f.title}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Caption / Description</label>
            <textarea
              value={selectedEvidence.caption}
              onChange={e => handleUpdate('caption', e.target.value)}
              rows={2}
              placeholder="Describe what this evidence shows..."
              className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 resize-none"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Tags</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {selectedEvidence.tags.map(t => (
                <span key={t} className="flex items-center gap-1 bg-cyber-panel border border-cyber-border rounded px-2 py-0.5 text-[10px] text-slate-300">
                  <Tag size={9} className="text-cyber-accent" />
                  {t}
                  <button onClick={() => handleRemoveTag(t)} className="text-slate-500 hover:text-red-400 transition-colors ml-0.5">
                    <X size={9} />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={tagInput}
                onChange={e => setTagInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAddTag()}
                placeholder="Add tag..."
                className="flex-1 bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
              />
              <button onClick={handleAddTag} className="btn-primary px-3 py-1 text-xs">Add</button>
            </div>
          </div>

          <div className="text-[10px] text-slate-600">
            Added {new Date(selectedEvidence.createdAt).toLocaleString()}
          </div>
        </div>
      )}

      {lightbox && (
        <div
          className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4 cursor-zoom-out"
          onClick={() => setLightbox(null)}
        >
          <button
            className="absolute top-4 right-4 text-white/60 hover:text-white transition-colors"
            onClick={() => setLightbox(null)}
          >
            <X size={24} />
          </button>
          <img
            src={lightbox.dataUrl}
            alt={lightbox.filename}
            className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
            onClick={e => e.stopPropagation()}
          />
          {lightbox.caption && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-black/70 text-white text-xs px-4 py-2 rounded-full max-w-md text-center">
              {lightbox.caption}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
