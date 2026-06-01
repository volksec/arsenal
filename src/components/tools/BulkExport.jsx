import { useState, useMemo } from 'react'
import { Download, FileJson, Table2, Check } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'

const EXPORT_FORMATS = {
  csv: { name: 'CSV', icon: Table2 },
  json: { name: 'JSON', icon: FileJson },
  jsonl: { name: 'JSONL', icon: FileJson }
}

const AVAILABLE_FIELDS = [
  { key: 'id', label: 'ID', default: true },
  { key: 'title', label: 'Title', default: true },
  { key: 'severity', label: 'Severity', default: true },
  { key: 'status', label: 'Status', default: true },
  { key: 'affectedComponent', label: 'Component', default: true },
  { key: 'targetName', label: 'Target', default: false },
  { key: 'description', label: 'Description', default: false },
  { key: 'impact', label: 'Impact', default: false },
  { key: 'remediation', label: 'Remediation', default: false },
  { key: 'scope', label: 'Scope', default: false },
  { key: 'cveId', label: 'CVE ID', default: false },
  { key: 'cwes', label: 'CWEs', default: false },
  { key: 'dueDate', label: 'Due Date', default: false },
  { key: 'createdAt', label: 'Created', default: false },
  { key: 'updatedAt', label: 'Updated', default: false }
]

function escapeCSV(value) {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export default function BulkExport() {
  const [findings] = useLocalStorage('pa::findings', [])
  const [format, setFormat] = useState('csv')
  const [selectedFields, setSelectedFields] = useState(
    new Set(AVAILABLE_FIELDS.filter(f => f.default).map(f => f.key))
  )
  const [filters, setFilters] = useState({
    severity: '',
    status: '',
    target: ''
  })
  const [exported, setExported] = useState(false)

  const filtered = useMemo(() => {
    return findings.filter(f => {
      if (filters.severity && f.severity !== filters.severity) return false
      if (filters.status && f.status !== filters.status) return false
      if (filters.target && f.targetName !== filters.target) return false
      return true
    })
  }, [findings, filters])

  const severities = [...new Set(findings.map(f => f.severity))]
  const statuses = [...new Set(findings.map(f => f.status))]
  const targets = [...new Set(findings.map(f => f.targetName).filter(Boolean))]

  const handleToggleField = (fieldKey) => {
    const newSet = new Set(selectedFields)
    if (newSet.has(fieldKey)) {
      newSet.delete(fieldKey)
    } else {
      newSet.add(fieldKey)
    }
    setSelectedFields(newSet)
  }

  const handleSelectAll = () => {
    if (selectedFields.size === AVAILABLE_FIELDS.length) {
      setSelectedFields(new Set())
    } else {
      setSelectedFields(new Set(AVAILABLE_FIELDS.map(f => f.key)))
    }
  }

  const handleExport = () => {
    let content = ''
    let filename = `findings-${Date.now()}`
    let type = 'text/plain'

    const fieldLabels = Array.from(selectedFields).map(key =>
      AVAILABLE_FIELDS.find(f => f.key === key)?.label || key
    )

    const fieldKeys = Array.from(selectedFields)

    if (format === 'csv') {
      filename += '.csv'
      type = 'text/csv'

      content = fieldLabels.map(escapeCSV).join(',') + '\n'
      content += filtered
        .map(f =>
          fieldKeys.map(key => {
            const value = key === 'cwes' ? (f.cwes || []).join(';') : f[key]
            return escapeCSV(value)
          }).join(',')
        )
        .join('\n')
    } else if (format === 'json') {
      filename += '.json'
      type = 'application/json'

      const data = filtered.map(f => {
        const obj = {}
        fieldKeys.forEach(key => {
          obj[key] = f[key]
        })
        return obj
      })

      content = JSON.stringify(data, null, 2)
    } else if (format === 'jsonl') {
      filename += '.jsonl'
      type = 'application/x-jsonlines'

      content = filtered
        .map(f => {
          const obj = {}
          fieldKeys.forEach(key => {
            obj[key] = f[key]
          })
          return JSON.stringify(obj)
        })
        .join('\n')
    }

    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)

    setExported(true)
    setTimeout(() => setExported(false), 2000)
  }

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Download size={18} className="text-cyber-accent" />
          <h2 className="text-sm font-semibold text-slate-200">Bulk Export</h2>
        </div>

        <div className="mb-6 p-4 bg-cyber-panel border border-cyber-border rounded-md">
          <div className="text-xs font-semibold text-slate-300 mb-3">Format</div>
          <div className="flex gap-2">
            {Object.entries(EXPORT_FORMATS).map(([key, fmt]) => (
              <button
                key={key}
                onClick={() => setFormat(key)}
                className={`flex items-center gap-2 px-3 py-2 rounded-md border transition-colors ${
                  format === key
                    ? 'border-cyber-accent bg-cyber-accent/10'
                    : 'border-cyber-border hover:border-cyber-accent/30'
                }`}
              >
                <fmt.icon size={14} />
                <span className="text-xs font-medium">{fmt.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mb-6 p-4 bg-cyber-panel border border-cyber-border rounded-md space-y-3">
          <div className="text-xs font-semibold text-slate-300">Filters</div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Severity</label>
              <select
                value={filters.severity}
                onChange={(e) => setFilters({ ...filters, severity: e.target.value })}
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200"
              >
                <option value="">All</option>
                {severities.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Status</label>
              <select
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200"
              >
                <option value="">All</option>
                {statuses.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Target</label>
              <select
                value={filters.target}
                onChange={(e) => setFilters({ ...filters, target: e.target.value })}
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200"
              >
                <option value="">All</option>
                {targets.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="text-[10px] text-slate-500">
            {filtered.length} / {findings.length} findings will be exported
          </div>
        </div>

        <div className="mb-6 p-4 bg-cyber-panel border border-cyber-border rounded-md">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-semibold text-slate-300">Fields</div>
            <button
              onClick={handleSelectAll}
              className="text-xs text-cyber-accent hover:text-cyber-accent/70"
            >
              {selectedFields.size === AVAILABLE_FIELDS.length ? 'Deselect All' : 'Select All'}
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
            {AVAILABLE_FIELDS.map(field => (
              <button
                key={field.key}
                onClick={() => handleToggleField(field.key)}
                className={`p-2 rounded-md border transition-colors text-left ${
                  selectedFields.has(field.key)
                    ? 'border-cyber-accent bg-cyber-accent/10'
                    : 'border-cyber-border hover:border-cyber-accent/30'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${
                    selectedFields.has(field.key)
                      ? 'bg-cyber-accent border-cyber-accent'
                      : 'border-cyber-border'
                  }`}>
                    {selectedFields.has(field.key) && (
                      <Check size={10} className="text-cyber-bg" />
                    )}
                  </div>
                  <span className="text-xs text-slate-200">{field.label}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={handleExport}
          disabled={filtered.length === 0 || selectedFields.size === 0}
          className={`w-full py-2 px-4 rounded-md font-medium text-sm flex items-center justify-center gap-2 transition-colors ${
            exported
              ? 'bg-green-500/20 text-green-400 border border-green-500/30'
              : 'btn-primary'
          }`}
        >
          {exported ? (
            <>
              <Check size={14} />
              Exported
            </>
          ) : (
            <>
              <Download size={14} />
              Export {filtered.length} findings
            </>
          )}
        </button>
      </div>

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-200 mb-3">Export Tips</h3>
        <ul className="space-y-2 text-xs text-slate-400">
          <li className="flex gap-2">
            <span className="text-cyber-accent">•</span>
            <span><strong>CSV:</strong> Open in Excel or Google Sheets for analysis</span>
          </li>
          <li className="flex gap-2">
            <span className="text-cyber-accent">•</span>
            <span><strong>JSON:</strong> Use for importing into other tools or APIs</span>
          </li>
          <li className="flex gap-2">
            <span className="text-cyber-accent">•</span>
            <span><strong>JSONL:</strong> One finding per line for streaming/logging</span>
          </li>
          <li className="flex gap-2">
            <span className="text-cyber-accent">•</span>
            <span>Use filters to export specific finding subsets</span>
          </li>
        </ul>
      </div>
    </div>
  )
}
