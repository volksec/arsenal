export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export function cls(...args) {
  return args.filter(Boolean).join(' ')
}

export function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text)
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  try { document.execCommand('copy') } catch {}
  document.body.removeChild(ta)
  return Promise.resolve()
}

export function downloadFile(filename, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function formatDate(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return iso
  }
}

export const SEVERITY = {
  critical: { label: 'Critical', cls: 'severity-critical', score: 4 },
  high:     { label: 'High',     cls: 'severity-high',     score: 3 },
  medium:   { label: 'Medium',   cls: 'severity-medium',   score: 2 },
  low:      { label: 'Low',      cls: 'severity-low',      score: 1 },
  info:     { label: 'Info',     cls: 'severity-info',     score: 0 }
}

export const STATUS = {
  open:        { label: 'Open',        color: 'bg-blue-700/30 text-blue-300 border-blue-700/40' },
  triaging:    { label: 'Triaging',    color: 'bg-purple-700/30 text-purple-300 border-purple-700/40' },
  confirmed:   { label: 'Confirmed',   color: 'bg-orange-700/30 text-orange-300 border-orange-700/40' },
  reported:    { label: 'Reported',    color: 'bg-cyan-700/30 text-cyan-300 border-cyan-700/40' },
  resolved:    { label: 'Resolved',    color: 'bg-green-700/30 text-green-300 border-green-700/40' },
  duplicate:   { label: 'Duplicate',   color: 'bg-slate-700/30 text-slate-300 border-slate-600/40' },
  ni:          { label: 'N/A',         color: 'bg-slate-700/30 text-slate-300 border-slate-600/40' }
}
