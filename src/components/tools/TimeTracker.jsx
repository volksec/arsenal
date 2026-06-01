import { useState, useMemo } from 'react'
import { Clock, Plus, Trash2, BarChart3 } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'
import { formatDate } from '../../lib/utils.js'

export default function TimeTracker() {
  const [findings, setFindings] = useLocalStorage('pa::findings', [])
  const [selectedFinding, setSelectedFinding] = useState(null)
  const [hours, setHours] = useState('')
  const [notes, setNotes] = useState('')

  const finding = useMemo(() =>
    findings.find(f => f.id === selectedFinding),
    [findings, selectedFinding]
  )

  const timeLog = useMemo(() => finding?.timeLog || [], [finding])

  const stats = useMemo(() => {
    const totalHours = timeLog.reduce((sum, entry) => sum + (entry.hours || 0), 0)
    const entries = timeLog.length
    const avgHours = entries > 0 ? (totalHours / entries).toFixed(1) : 0

    return { totalHours: totalHours.toFixed(1), entries, avgHours }
  }, [timeLog])

  const handleAddTime = () => {
    if (!hours || !selectedFinding || parseFloat(hours) <= 0) return

    const newEntry = {
      id: Date.now().toString(),
      hours: parseFloat(hours),
      notes: notes || '',
      date: new Date().toISOString()
    }

    setFindings(findings.map(f =>
      f.id === selectedFinding
        ? {
            ...f,
            timeLog: [...(f.timeLog || []), newEntry],
            updatedAt: new Date().toISOString()
          }
        : f
    ))

    setHours('')
    setNotes('')
  }

  const handleDeleteEntry = (entryId) => {
    setFindings(findings.map(f =>
      f.id === selectedFinding
        ? {
            ...f,
            timeLog: (f.timeLog || []).filter(e => e.id !== entryId),
            updatedAt: new Date().toISOString()
          }
        : f
    ))
  }

  const portfolioStats = useMemo(() => {
    let total = 0
    let count = 0
    findings.forEach(f => {
      const ft = (f.timeLog || []).reduce((sum, e) => sum + (e.hours || 0), 0)
      total += ft
      if (ft > 0) count++
    })
    return {
      totalHours: total.toFixed(1),
      findingsTracked: count,
      avgPerFinding: count > 0 ? (total / count).toFixed(1) : 0,
      totalFindings: findings.length
    }
  }, [findings])

  const topTimeConsumers = useMemo(() => {
    return findings
      .map(f => ({
        ...f,
        hours: (f.timeLog || []).reduce((sum, e) => sum + (e.hours || 0), 0)
      }))
      .filter(f => f.hours > 0)
      .sort((a, b) => b.hours - a.hours)
      .slice(0, 5)
  }, [findings])

  const timeByStatus = useMemo(() => {
    const byStatus = {}
    findings.forEach(f => {
      const hours = (f.timeLog || []).reduce((sum, e) => sum + (e.hours || 0), 0)
      if (hours > 0) {
        byStatus[f.status] = (byStatus[f.status] || 0) + hours
      }
    })
    return byStatus
  }, [findings])

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Clock size={18} className="text-cyber-accent" />
          <h2 className="text-sm font-semibold text-slate-200">Time Tracker</h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
            <div className="text-xs text-slate-400 mb-1">Total Hours Tracked</div>
            <div className="text-2xl font-bold text-slate-100">{portfolioStats.totalHours}</div>
            <div className="text-xs text-slate-500 mt-1">hrs</div>
          </div>
          <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
            <div className="text-xs text-slate-400 mb-1">Findings with Time</div>
            <div className="text-2xl font-bold text-cyber-accent">{portfolioStats.findingsTracked}</div>
            <div className="text-xs text-slate-500 mt-1">of {portfolioStats.totalFindings}</div>
          </div>
          <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
            <div className="text-xs text-slate-400 mb-1">Avg Time per Finding</div>
            <div className="text-2xl font-bold text-slate-100">{portfolioStats.avgPerFinding}</div>
            <div className="text-xs text-slate-500 mt-1">hrs</div>
          </div>
          <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
            <div className="text-xs text-slate-400 mb-1">Cost Estimate (@ $150/hr)</div>
            <div className="text-2xl font-bold text-slate-100">${(parseFloat(portfolioStats.totalHours) * 150).toLocaleString()}</div>
            <div className="text-xs text-slate-500 mt-1">est.</div>
          </div>
        </div>

        {!selectedFinding ? (
          <div className="space-y-2">
            <div className="text-xs text-slate-400 mb-4">Select a finding to track time</div>
            {findings.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm">
                No findings available
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {findings.map(f => {
                  const fHours = (f.timeLog || []).reduce((sum, e) => sum + (e.hours || 0), 0)
                  return (
                    <button
                      key={f.id}
                      onClick={() => setSelectedFinding(f.id)}
                      className="w-full p-3 text-left rounded-md border border-cyber-border hover:border-cyber-accent/40 bg-cyber-panel/50 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-slate-100 truncate">{f.title}</div>
                          <div className="text-xs text-slate-500 mt-1">{f.affectedComponent}</div>
                        </div>
                        {fHours > 0 && (
                          <div className="text-sm font-semibold text-cyber-accent ml-2">
                            {fHours.toFixed(1)}h
                          </div>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-sm font-semibold text-slate-100">{finding?.title}</div>
                <div className="text-xs text-slate-500">{finding?.affectedComponent}</div>
              </div>
              <button
                onClick={() => setSelectedFinding(null)}
                className="btn-ghost text-xs"
              >
                Back
              </button>
            </div>

            {/* Add time form */}
            <div className="p-4 bg-cyber-panel border border-cyber-border rounded-md space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Hours</label>
                  <input
                    type="number"
                    min="0.25"
                    step="0.25"
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                    placeholder="0.5"
                    className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-xs text-slate-400 block mb-1">Notes</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="What did you work on?"
                    className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200"
                  />
                </div>
              </div>
              <button
                onClick={handleAddTime}
                disabled={!hours || parseFloat(hours) <= 0}
                className="btn-primary w-full flex items-center justify-center gap-2"
              >
                <Plus size={14} />
                Log Time
              </button>
            </div>

            {/* Time log summary */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-3 bg-cyber-bg border border-cyber-border rounded-md">
                <div className="text-xs text-slate-400">Total</div>
                <div className="text-lg font-bold text-slate-100">{stats.totalHours}h</div>
              </div>
              <div className="p-3 bg-cyber-bg border border-cyber-border rounded-md">
                <div className="text-xs text-slate-400">Entries</div>
                <div className="text-lg font-bold text-slate-100">{stats.entries}</div>
              </div>
              <div className="p-3 bg-cyber-bg border border-cyber-border rounded-md">
                <div className="text-xs text-slate-400">Average</div>
                <div className="text-lg font-bold text-slate-100">{stats.avgHours}h</div>
              </div>
            </div>

            {/* Time entries */}
            <div className="space-y-2 max-h-64 overflow-y-auto">
              <div className="text-xs font-semibold text-slate-400">Time Log</div>
              {timeLog.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-4">No time entries yet</div>
              ) : (
                timeLog.sort((a, b) => new Date(b.date) - new Date(a.date)).map(entry => (
                  <div
                    key={entry.id}
                    className="p-3 bg-cyber-panel border border-cyber-border/50 rounded-md flex items-start justify-between"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-200">{entry.hours}h</div>
                      {entry.notes && (
                        <div className="text-xs text-slate-400 mt-1">{entry.notes}</div>
                      )}
                      <div className="text-xs text-slate-600 mt-1">{formatDate(entry.date)}</div>
                    </div>
                    <button
                      onClick={() => handleDeleteEntry(entry.id)}
                      className="ml-2 p-1.5 hover:bg-red-500/10 rounded text-red-400 transition-colors"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Time analysis */}
      {topTimeConsumers.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
            <BarChart3 size={14} />
            Top Time Consumers
          </h3>
          <div className="space-y-2">
            {topTimeConsumers.map((f, idx) => {
              const maxHours = topTimeConsumers[0].hours
              const pct = (f.hours / maxHours) * 100
              return (
                <div key={f.id}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="text-xs font-medium text-slate-100 truncate flex-1">{idx + 1}. {f.title}</div>
                    <div className="text-xs text-cyber-accent font-semibold">{f.hours.toFixed(1)}h</div>
                  </div>
                  <div className="h-2 bg-cyber-panel rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-500 to-purple-500 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Time by status */}
      {Object.keys(timeByStatus).length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-200 mb-3">Hours by Status</h3>
          <div className="space-y-2">
            {Object.entries(timeByStatus)
              .sort((a, b) => b[1] - a[1])
              .map(([status, hours]) => (
                <div key={status} className="flex items-center justify-between p-2 bg-cyber-panel rounded-md">
                  <div className="text-xs text-slate-300 capitalize">{status}</div>
                  <div className="text-sm font-semibold text-cyber-accent">{hours.toFixed(1)}h</div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
