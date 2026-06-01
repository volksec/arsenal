import { useState, useMemo } from 'react'
import { GitMerge, AlertCircle, CheckCircle2, Trash2 } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'
import { SEVERITY, STATUS } from '../../lib/utils.js'

function levenshteinDistance(a, b) {
  const matrix = []
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i]
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j
  }
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      const cost = a[j - 1] === b[i - 1] ? 0 : 1
      matrix[i][j] = Math.min(
        matrix[i][j - 1] + 1,
        matrix[i - 1][j] + 1,
        matrix[i - 1][j - 1] + cost
      )
    }
  }
  return matrix[b.length][a.length]
}

function findDuplicates(findings) {
  const candidates = []
  for (let i = 0; i < findings.length; i++) {
    for (let j = i + 1; j < findings.length; j++) {
      const a = findings[i]
      const b = findings[j]

      const titleDist = levenshteinDistance(a.title.toLowerCase(), b.title.toLowerCase())
      const titleSimilarity = 1 - titleDist / Math.max(a.title.length, b.title.length)

      const scopeMatch = a.affectedComponent === b.affectedComponent
      const targetMatch = a.targetId === b.targetId

      const severityMatch = a.severity === b.severity ? 1 : 0.7

      const score = (titleSimilarity * 0.5 + (scopeMatch ? 0.3 : 0) + (targetMatch ? 0.2 : 0)) * severityMatch

      if (score >= 0.65) {
        candidates.push({
          score: Math.round(score * 100),
          findings: [a, b],
          ids: [a.id, b.id]
        })
      }
    }
  }

  return candidates.sort((a, b) => b.score - a.score)
}

export default function FindingMerger() {
  const [findings, setFindings] = useLocalStorage('pa::findings', [])
  const [selected, setSelected] = useState(new Set())
  const [primaryId, setPrimaryId] = useState(null)
  const [mergeStatus, setMergeStatus] = useState(null)

  const duplicates = useMemo(() => findDuplicates(findings), [findings])

  const handleSelectDuplicate = (ids) => {
    const newSet = new Set(selected)
    ids.forEach(id => {
      if (newSet.has(id)) newSet.delete(id)
      else newSet.add(id)
    })
    setSelected(newSet)
  }

  const handleMerge = () => {
    if (selected.size < 2 || !primaryId) return

    const selectedIds = Array.from(selected)
    const primary = findings.find(f => f.id === primaryId)
    const toMerge = findings.filter(f => selectedIds.includes(f.id) && f.id !== primaryId)

    const mergedLabels = new Set([...(primary.labels || []), ...toMerge.flatMap(f => f.labels || [])])
    const mergedComments = [
      primary.comments || [],
      ...toMerge.map(f => ({
        merged_from: f.id,
        title: f.title,
        severity: f.severity
      }))
    ]

    const updated = findings.map(f => {
      if (f.id === primaryId) {
        return {
          ...f,
          labels: Array.from(mergedLabels),
          comments: mergedComments,
          updatedAt: new Date().toISOString()
        }
      }
      if (selectedIds.includes(f.id)) {
        return { ...f, status: 'duplicate', duplicateOf: primaryId, updatedAt: new Date().toISOString() }
      }
      return f
    })

    setFindings(updated)
    setSelected(new Set())
    setPrimaryId(null)
    setMergeStatus({ type: 'success', count: selectedIds.length })
    setTimeout(() => setMergeStatus(null), 3000)
  }

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <GitMerge size={18} className="text-cyber-accent" />
          <h2 className="text-sm font-semibold text-slate-200">Finding Merger</h2>
        </div>

        {mergeStatus && (
          <div className={`mb-4 p-3 rounded-md flex items-center gap-2 ${
            mergeStatus.type === 'success'
              ? 'bg-green-500/10 border border-green-500/30'
              : 'bg-red-500/10 border border-red-500/30'
          }`}>
            {mergeStatus.type === 'success' ? (
              <>
                <CheckCircle2 size={14} className="text-green-400 shrink-0" />
                <span className="text-xs text-green-400">{mergeStatus.count} findings merged successfully</span>
              </>
            ) : (
              <>
                <AlertCircle size={14} className="text-red-400 shrink-0" />
                <span className="text-xs text-red-400">{mergeStatus.error}</span>
              </>
            )}
          </div>
        )}

        <div className="text-xs text-slate-400 mb-4">
          Found <span className="text-cyber-accent font-semibold">{duplicates.length}</span> potential duplicate pairs
        </div>

        {duplicates.length === 0 ? (
          <div className="text-center py-8">
            <div className="text-sm text-slate-400">No similar findings detected</div>
          </div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {duplicates.map((dup, idx) => (
              <div
                key={idx}
                className={`p-3 border rounded-md cursor-pointer transition-colors ${
                  selected.has(dup.ids[0]) && selected.has(dup.ids[1])
                    ? 'border-cyber-accent/60 bg-cyber-accent/5'
                    : 'border-cyber-border hover:border-cyber-accent/30 bg-cyber-panel/50'
                }`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div
                    className="flex-1"
                    onClick={() => handleSelectDuplicate(dup.ids)}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <input
                        type="checkbox"
                        checked={selected.has(dup.ids[0]) && selected.has(dup.ids[1])}
                        onChange={() => {}}
                        className="w-4 h-4 rounded border-cyber-border"
                      />
                      <span className="text-xs font-semibold text-cyber-accent">{dup.score}% match</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {dup.findings.map((f, i) => (
                    <div
                      key={i}
                      className={`p-2 rounded border ${
                        selected.has(f.id)
                          ? 'border-cyber-accent bg-cyber-accent/10'
                          : 'border-cyber-border/50 bg-cyber-bg/50'
                      } cursor-pointer transition-colors`}
                      onClick={() => setPrimaryId(primaryId === f.id ? null : f.id)}
                    >
                      <div className="text-xs font-medium text-slate-100 truncate mb-1">{f.title}</div>
                      <div className="flex items-center gap-1 text-[10px] text-slate-400 mb-1">
                        <span className={`badge ${SEVERITY[f.severity]?.cls}`}>
                          {SEVERITY[f.severity]?.label}
                        </span>
                        <span className="chip">{f.affectedComponent}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 flex items-center justify-between">
                        <span>{f.targetName}</span>
                        {primaryId === f.id && (
                          <span className="text-cyber-accent font-semibold">Primary</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {selected.size >= 2 && primaryId && (
          <div className="mt-4 flex gap-2">
            <button
              onClick={handleMerge}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              <GitMerge size={14} />
              Merge {selected.size} findings
            </button>
            <button
              onClick={() => {
                setSelected(new Set())
                setPrimaryId(null)
              }}
              className="btn-ghost flex-1"
            >
              Cancel
            </button>
          </div>
        )}

        {selected.size < 2 && selected.size > 0 && (
          <div className="mt-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-md flex items-start gap-2">
            <AlertCircle size={14} className="text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-xs text-yellow-300">
              Select at least 2 findings and choose one as primary
            </div>
          </div>
        )}
      </div>

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
          <Trash2 size={14} className="text-red-400" />
          Clean up marked duplicates
        </h3>
        <div className="text-xs text-slate-400 mb-3">
          Permanently delete findings marked as duplicates
        </div>
        {findings.filter(f => f.status === 'duplicate').length === 0 ? (
          <div className="text-xs text-slate-500">No duplicate findings to clean up</div>
        ) : (
          <button
            onClick={() => {
              const cleaned = findings.filter(f => f.status !== 'duplicate')
              setFindings(cleaned)
              setMergeStatus({ type: 'success', count: findings.length - cleaned.length })
              setTimeout(() => setMergeStatus(null), 3000)
            }}
            className="btn-ghost text-red-400 hover:bg-red-500/10 w-full"
          >
            Delete {findings.filter(f => f.status === 'duplicate').length} duplicate findings
          </button>
        )}
      </div>
    </div>
  )
}
