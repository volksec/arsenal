import { useMemo } from 'react'
import { Zap, TrendingUp, AlertTriangle, Target } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'
import { SEVERITY } from '../../lib/utils.js'

export default function HotspotAnalysis() {
  const [findings] = useLocalStorage('pa::findings', [])

  const hotspots = useMemo(() => {
    const components = {}
    const scopes = {}

    findings.forEach(f => {
      const comp = f.affectedComponent || 'Unknown'
      const scope = f.scope || 'General'

      // Component analysis
      if (!components[comp]) {
        components[comp] = {
          count: 0,
          critical: 0,
          high: 0,
          medium: 0,
          low: 0,
          resolved: 0,
          open: 0,
          findings: []
        }
      }
      components[comp].count++
      components[comp].findings.push(f)
      components[comp][f.severity]++
      if (f.status === 'resolved') components[comp].resolved++
      else components[comp].open++

      // Scope analysis
      if (!scopes[scope]) {
        scopes[scope] = {
          count: 0,
          critical: 0,
          high: 0,
          findings: []
        }
      }
      scopes[scope].count++
      scopes[scope].findings.push(f)
      if (f.severity === 'critical') scopes[scope].critical++
      if (f.severity === 'high') scopes[scope].high++
    })

    return { components, scopes }
  }, [findings])

  const topComponents = useMemo(() => {
    return Object.entries(hotspots.components)
      .sort(([, a], [, b]) => {
        const scoreA = (a.critical * 10 + a.high * 5 + a.medium * 2) / a.count
        const scoreB = (b.critical * 10 + b.high * 5 + b.medium * 2) / b.count
        return scoreB - scoreA
      })
      .slice(0, 10)
  }, [hotspots])

  const topScopes = useMemo(() => {
    return Object.entries(hotspots.scopes)
      .sort(([, a], [, b]) => (b.critical + b.high) - (a.critical + a.high))
      .slice(0, 6)
  }, [hotspots])

  const vulnerabilityDensity = useMemo(() => {
    const components = Object.entries(hotspots.components)
      .map(([name, stats]) => ({
        name,
        density: stats.count,
        severity: stats.critical + stats.high,
        resolution: stats.resolved / stats.count
      }))
      .filter(c => c.density >= 2)
      .sort((a, b) => b.severity - a.severity)
    return components
  }, [hotspots])

  const criticality = useMemo(() => {
    const items = []
    Object.entries(hotspots.components).forEach(([name, stats]) => {
      if (stats.critical > 0 || stats.high > 0) {
        items.push({
          name,
          critical: stats.critical,
          high: stats.high,
          total: stats.count,
          riskScore: stats.critical * 10 + stats.high * 5
        })
      }
    })
    return items.sort((a, b) => b.riskScore - a.riskScore).slice(0, 8)
  }, [hotspots])

  const metrics = useMemo(() => {
    const totalComponents = Object.keys(hotspots.components).length
    const highVulnComponents = Object.values(hotspots.components)
      .filter(c => c.critical > 0 || c.high > 0).length
    const avgVulnPerComponent = (findings.length / totalComponents).toFixed(1)
    const mostVulnerable = topComponents[0]?.[0] || 'N/A'

    return {
      totalComponents,
      highVulnComponents,
      avgVulnPerComponent,
      mostVulnerable
    }
  }, [hotspots, findings, topComponents])

  const riskTrend = useMemo(() => {
    if (findings.length === 0) return []

    const byMonth = {}
    findings.forEach(f => {
      const date = new Date(f.createdAt)
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

      if (!byMonth[monthKey]) {
        byMonth[monthKey] = { critical: 0, high: 0, medium: 0, low: 0 }
      }

      byMonth[monthKey][f.severity]++
    })

    return Object.entries(byMonth)
      .sort()
      .slice(-6)
      .map(([month, counts]) => ({
        month: month.split('-')[1] + '/' + month.split('-')[0].slice(2),
        critical: counts.critical,
        high: counts.high,
        medium: counts.medium,
        low: counts.low,
        total: Object.values(counts).reduce((a, b) => a + b, 0)
      }))
  }, [findings])

  return (
    <div className="space-y-4">
      {/* Key Metrics */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Zap size={18} className="text-cyber-accent" />
          <h2 className="text-sm font-semibold text-slate-200">Hotspot Analysis</h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
            <div className="text-xs text-slate-400 mb-1">Total Components</div>
            <div className="text-2xl font-bold text-slate-100">{metrics.totalComponents}</div>
          </div>
          <div className="p-3 bg-orange-500/10 border border-orange-500/30 rounded-md">
            <div className="text-xs text-orange-400 mb-1">High Vulnerability</div>
            <div className="text-2xl font-bold text-orange-400">{metrics.highVulnComponents}</div>
          </div>
          <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
            <div className="text-xs text-slate-400 mb-1">Avg Vuln/Component</div>
            <div className="text-2xl font-bold text-slate-100">{metrics.avgVulnPerComponent}</div>
          </div>
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-md">
            <div className="text-xs text-red-400 mb-1">Most Vulnerable</div>
            <div className="text-sm font-bold text-red-400 truncate">{metrics.mostVulnerable}</div>
          </div>
        </div>
      </div>

      {/* Criticality Ranking */}
      {criticality.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
            <AlertTriangle size={14} className="text-red-400" />
            Critical Components
          </h3>
          <div className="space-y-2">
            {criticality.map((comp, idx) => (
              <div key={comp.name} className="p-3 bg-cyber-panel border border-cyber-border/50 rounded-md">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-100 truncate">
                      {idx + 1}. {comp.name}
                    </div>
                  </div>
                  <div className="text-xs font-semibold ml-2">
                    <span className="text-red-400">{comp.critical}C</span> {' '}
                    <span className="text-orange-400">{comp.high}H</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className="flex-1 h-1.5 bg-cyber-bg rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-red-500 to-orange-500"
                      style={{ width: `${Math.min(100, (comp.riskScore / 50) * 100)}%` }}
                    />
                  </div>
                  <div className="text-xs text-slate-500">{comp.total} findings</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Vulnerability Density */}
      {vulnerabilityDensity.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
            <Target size={14} className="text-cyber-accent" />
            Vulnerability Density (2+ findings)
          </h3>
          <div className="space-y-2">
            {vulnerabilityDensity.map((comp) => (
              <div key={comp.name} className="p-2 bg-cyber-panel border border-cyber-border/50 rounded-md">
                <div className="flex items-center justify-between mb-1">
                  <div className="text-xs font-medium text-slate-200 truncate flex-1">{comp.name}</div>
                  <div className="text-xs text-slate-500 ml-2">{comp.density} findings</div>
                </div>
                <div className="h-1.5 bg-cyber-bg rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      comp.severity >= 3 ? 'bg-red-500' :
                      comp.severity >= 1 ? 'bg-orange-500' :
                      'bg-yellow-500'
                    }`}
                    style={{
                      width: `${Math.min(100, (comp.severity / 5) * 100)}%`
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Components by Count */}
      {topComponents.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-200 mb-3">Top Components by Findings</h3>
          <div className="space-y-2">
            {topComponents.map(([name, stats], idx) => {
              const total = stats.count
              const criticalPct = (stats.critical / total) * 100
              return (
                <div key={name} className="p-2 bg-cyber-panel border border-cyber-border/50 rounded-md">
                  <div className="flex items-center justify-between mb-1">
                    <div className="text-xs font-medium text-slate-200 flex-1 truncate">{idx + 1}. {name}</div>
                    <div className="flex gap-1 ml-2">
                      {stats.critical > 0 && <span className="text-[10px] px-1.5 py-0.5 bg-red-500/20 text-red-400 rounded">{stats.critical}C</span>}
                      {stats.high > 0 && <span className="text-[10px] px-1.5 py-0.5 bg-orange-500/20 text-orange-400 rounded">{stats.high}H</span>}
                    </div>
                  </div>
                  <div className="h-1 bg-cyber-bg rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-500 to-purple-500"
                      style={{ width: `${Math.min(100, (total / topComponents[0][1].count) * 100)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Vulnerability Trend */}
      {riskTrend.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
            <TrendingUp size={14} className="text-cyber-accent" />
            Discovery Trend (Last 6 Months)
          </h3>
          <div className="space-y-2">
            {riskTrend.map((month) => (
              <div key={month.month} className="flex items-center justify-between p-2 bg-cyber-panel/50 rounded-md">
                <div className="text-xs font-medium text-slate-300 w-12">{month.month}</div>
                <div className="flex-1 ml-4 flex items-center gap-1">
                  {month.critical > 0 && (
                    <div className="h-6 bg-red-500/70 rounded px-1 text-[10px] text-white font-bold flex items-center"
                      style={{ width: `${month.critical * 8}px` }}>
                      {month.critical > 2 && month.critical}
                    </div>
                  )}
                  {month.high > 0 && (
                    <div className="h-6 bg-orange-500/70 rounded px-1 text-[10px] text-white font-bold flex items-center"
                      style={{ width: `${month.high * 8}px` }}>
                      {month.high > 2 && month.high}
                    </div>
                  )}
                  {month.medium > 0 && (
                    <div className="h-6 bg-yellow-500/60 rounded px-1 text-[10px] text-white font-bold flex items-center"
                      style={{ width: `${Math.max(20, month.medium * 5)}px` }}>
                      {month.medium > 3 && month.medium}
                    </div>
                  )}
                </div>
                <div className="text-xs text-slate-500 ml-2">{month.total}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
