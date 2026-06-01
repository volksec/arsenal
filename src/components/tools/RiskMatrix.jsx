import { useState, useMemo } from 'react'
import { Grid3x3, Plus, Maximize2 } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'
import { SEVERITY } from '../../lib/utils.js'

const LIKELIHOOD_LEVELS = ['Unlikely', 'Possible', 'Probable', 'Very Likely']
const IMPACT_LEVELS = ['Low', 'Medium', 'High', 'Critical']

function severityToLikelihood(severity) {
  const map = { critical: 3, high: 2, medium: 1, low: 0, info: 0 }
  return map[severity] || 0
}

function severityToImpact(severity) {
  const map = { critical: 3, high: 3, medium: 1, low: 0, info: 0 }
  return map[severity] || 0
}

export default function RiskMatrix() {
  const [findings] = useLocalStorage('pa::findings', [])
  const [hoveredCell, setHoveredCell] = useState(null)
  const [expandedCell, setExpandedCell] = useState(null)

  const matrix = useMemo(() => {
    const grid = Array(4).fill(null).map(() => Array(4).fill([]))

    findings.forEach(f => {
      const likelihood = severityToLikelihood(f.severity)
      const impact = severityToImpact(f.severity)
      grid[impact][likelihood] = [...(grid[impact][likelihood] || []), f]
    })

    return grid
  }, [findings])

  const cellFindings = useMemo(() => {
    if (!expandedCell) return []
    const [impact, likelihood] = expandedCell
    return matrix[impact][likelihood]
  }, [expandedCell, matrix])

  const getRiskColor = (impact, likelihood) => {
    const risk = (impact + 1) * (likelihood + 1)
    if (risk >= 12) return { bg: 'bg-red-500/80', text: 'text-red-400', label: 'Critical' }
    if (risk >= 8) return { bg: 'bg-orange-500/70', text: 'text-orange-400', label: 'High' }
    if (risk >= 4) return { bg: 'bg-yellow-500/60', text: 'text-yellow-400', label: 'Medium' }
    return { bg: 'bg-blue-500/50', text: 'text-blue-400', label: 'Low' }
  }

  const totalOpen = findings.filter(f => f.status !== 'resolved').length
  const criticalRisk = findings.filter(f => {
    const risk = (severityToImpact(f.severity) + 1) * (severityToLikelihood(f.severity) + 1)
    return risk >= 12 && f.status !== 'resolved'
  }).length

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Grid3x3 size={18} className="text-cyber-accent" />
          <h2 className="text-sm font-semibold text-slate-200">Risk Matrix</h2>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
            <div className="text-xs text-slate-400 mb-1">Open Findings</div>
            <div className="text-2xl font-bold text-slate-100">{totalOpen}</div>
          </div>
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-md">
            <div className="text-xs text-red-400 mb-1">Critical Risk</div>
            <div className="text-2xl font-bold text-red-400">{criticalRisk}</div>
          </div>
        </div>

        {findings.length === 0 ? (
          <div className="text-center py-12 text-slate-400 text-sm">
            No findings to display on risk matrix
          </div>
        ) : (
          <>
            <div className="overflow-x-auto mb-4">
              <div className="inline-block min-w-full">
                {/* Y-axis label */}
                <div className="flex items-center">
                  <div className="w-20 h-24 flex items-center justify-center">
                    <div className="text-xs text-slate-400 -rotate-90 transform origin-center whitespace-nowrap">
                      IMPACT
                    </div>
                  </div>

                  {/* Matrix grid */}
                  <div className="flex flex-col-reverse">
                    {IMPACT_LEVELS.map((impactLabel, impactIdx) => (
                      <div key={impactIdx} className="flex items-center">
                        <div className="w-16 h-16 flex items-center justify-center text-[10px] text-slate-500 font-semibold">
                          {impactLabel}
                        </div>
                        {LIKELIHOOD_LEVELS.map((likelihoodLabel, likelihoodIdx) => {
                          const count = matrix[impactIdx][likelihoodIdx]?.length || 0
                          const color = getRiskColor(impactIdx, likelihoodIdx)
                          return (
                            <button
                              key={`${impactIdx}-${likelihoodIdx}`}
                              onClick={() => count > 0 && setExpandedCell([impactIdx, likelihoodIdx])}
                              onMouseEnter={() => count > 0 && setHoveredCell([impactIdx, likelihoodIdx])}
                              onMouseLeave={() => setHoveredCell(null)}
                              className={`w-20 h-16 border border-cyber-border rounded-md flex flex-col items-center justify-center transition-all ${
                                count > 0 ? color.bg + ' cursor-pointer hover:shadow-lg' : 'bg-cyber-panel/30'
                              } ${
                                hoveredCell?.[0] === impactIdx && hoveredCell?.[1] === likelihoodIdx
                                  ? 'ring-2 ring-cyber-accent'
                                  : ''
                              }`}
                            >
                              {count > 0 && (
                                <>
                                  <div className="text-sm font-bold text-white">{count}</div>
                                  <div className={`text-[10px] ${color.text}`}>{color.label}</div>
                                </>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    ))}

                    {/* X-axis labels */}
                    <div className="flex items-center">
                      <div className="w-16" />
                      {LIKELIHOOD_LEVELS.map((label, idx) => (
                        <div key={idx} className="w-20 h-8 flex items-center justify-center text-[10px] text-slate-500 font-semibold">
                          {label}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* X-axis label */}
            <div className="text-center text-xs text-slate-400">LIKELIHOOD →</div>

            {/* Risk zones legend */}
            <div className="grid grid-cols-4 gap-2 mt-6 pt-4 border-t border-cyber-border">
              <div className="p-2 rounded-md bg-red-500/10 border border-red-500/30">
                <div className="text-xs text-red-400 font-semibold">Critical</div>
                <div className="text-[10px] text-red-300">Risk ≥ 12</div>
              </div>
              <div className="p-2 rounded-md bg-orange-500/10 border border-orange-500/30">
                <div className="text-xs text-orange-400 font-semibold">High</div>
                <div className="text-[10px] text-orange-300">Risk 8-11</div>
              </div>
              <div className="p-2 rounded-md bg-yellow-500/10 border border-yellow-500/30">
                <div className="text-xs text-yellow-400 font-semibold">Medium</div>
                <div className="text-[10px] text-yellow-300">Risk 4-7</div>
              </div>
              <div className="p-2 rounded-md bg-blue-500/10 border border-blue-500/30">
                <div className="text-xs text-blue-400 font-semibold">Low</div>
                <div className="text-[10px] text-blue-300">Risk &lt; 4</div>
              </div>
            </div>
          </>
        )}
      </div>

      {expandedCell && cellFindings.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-200">
              {cellFindings.length} Finding{cellFindings.length !== 1 ? 's' : ''} - {
                getRiskColor(...expandedCell).label
              }
            </h3>
            <button
              onClick={() => setExpandedCell(null)}
              className="btn-ghost text-xs"
            >
              Close
            </button>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {cellFindings.map(f => (
              <div key={f.id} className="p-3 bg-cyber-panel border border-cyber-border/50 rounded-md">
                <div className="text-sm font-medium text-slate-100 truncate">{f.title}</div>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`badge ${SEVERITY[f.severity]?.cls}`}>
                    {SEVERITY[f.severity]?.label}
                  </span>
                  <span className="chip">{f.affectedComponent}</span>
                  <span className={`text-[10px] ${
                    f.status === 'resolved' ? 'text-green-400' :
                    f.status === 'open' ? 'text-red-400' :
                    'text-yellow-400'
                  }`}>
                    {f.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
