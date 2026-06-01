import { useState, useMemo } from 'react'
import { History, ChevronDown, ChevronUp } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'
import { formatDate } from '../../lib/utils.js'

export default function FindingHistory() {
  const [findings] = useLocalStorage('pa::findings', [])
  const [selectedFinding, setSelectedFinding] = useState(null)
  const [expanded, setExpanded] = useState(new Set())

  const finding = useMemo(() =>
    findings.find(f => f.id === selectedFinding),
    [findings, selectedFinding]
  )

  const history = useMemo(() => {
    if (!finding) return []

    const events = []

    // Creation event
    events.push({
      timestamp: finding.createdAt,
      type: 'created',
      label: 'Created',
      details: `Finding created in system`
    })

    // Status changes from changelog
    if (finding.changelog) {
      finding.changelog.forEach(entry => {
        if (entry.type === 'status') {
          events.push({
            timestamp: entry.date,
            type: 'status_change',
            label: 'Status Changed',
            details: `${entry.from} → ${entry.to}`
          })
        }
        if (entry.type === 'severity') {
          events.push({
            timestamp: entry.date,
            type: 'severity_change',
            label: 'Severity Updated',
            details: `${entry.from} → ${entry.to}`
          })
        }
        if (entry.type === 'assigned') {
          events.push({
            timestamp: entry.date,
            type: 'assigned',
            label: 'Assigned',
            details: entry.to
          })
        }
      })
    }

    // Update event (if different from creation)
    if (finding.updatedAt && finding.updatedAt !== finding.createdAt) {
      const hasUpdate = !events.some(e => e.timestamp === finding.updatedAt)
      if (hasUpdate) {
        events.push({
          timestamp: finding.updatedAt,
          type: 'updated',
          label: 'Modified',
          details: 'Finding details were updated'
        })
      }
    }

    // Time tracking entries
    if (finding.timeLog && finding.timeLog.length > 0) {
      finding.timeLog.forEach(entry => {
        events.push({
          timestamp: entry.date,
          type: 'time_logged',
          label: 'Time Logged',
          details: `${entry.hours}h${entry.notes ? ': ' + entry.notes : ''}`
        })
      })
    }

    // Resolution event
    if (finding.status === 'resolved' && finding.resolvedAt) {
      events.push({
        timestamp: finding.resolvedAt,
        type: 'resolved',
        label: 'Resolved',
        details: `Finding marked as resolved`
      })
    }

    return events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
  }, [finding])

  const stats = useMemo(() => {
    if (!history.length) return {}

    const creation = new Date(history[history.length - 1].timestamp)
    const latest = new Date(history[0].timestamp)
    const daysSincCreation = Math.floor((latest - creation) / (1000 * 60 * 60 * 24))

    const statusChanges = history.filter(e => e.type === 'status_change').length
    const timeLogs = history.filter(e => e.type === 'time_logged').length
    const totalHours = finding?.timeLog?.reduce((sum, e) => sum + e.hours, 0) || 0

    return {
      daysSincCreation,
      statusChanges,
      timeLogs,
      totalHours: totalHours.toFixed(1),
      totalEvents: history.length
    }
  }, [history, finding])

  const findingsWithHistory = useMemo(() => {
    return findings
      .map(f => ({
        ...f,
        eventCount: (f.changelog?.length || 0) + (f.timeLog?.length || 0) + 1
      }))
      .filter(f => f.eventCount > 0)
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  }, [findings])

  const typeColors = {
    created: 'bg-green-500/20 text-green-400',
    updated: 'bg-blue-500/20 text-blue-400',
    status_change: 'bg-cyan-500/20 text-cyan-400',
    severity_change: 'bg-orange-500/20 text-orange-400',
    time_logged: 'bg-purple-500/20 text-purple-400',
    assigned: 'bg-pink-500/20 text-pink-400',
    resolved: 'bg-green-500/20 text-green-400'
  }

  const typeLabels = {
    created: '📝',
    updated: '✏️',
    status_change: '→',
    severity_change: '⚠️',
    time_logged: '⏱️',
    assigned: '👤',
    resolved: '✅'
  }

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <History size={18} className="text-cyber-accent" />
          <h2 className="text-sm font-semibold text-slate-200">Finding History</h2>
        </div>

        {!selectedFinding ? (
          <div className="space-y-2">
            <div className="text-xs text-slate-400 mb-4">
              {findingsWithHistory.length} finding{findingsWithHistory.length !== 1 ? 's' : ''} with activity
            </div>
            {findingsWithHistory.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm">
                No findings with history yet
              </div>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {findingsWithHistory.map(f => (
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
                      <div className="text-xs font-semibold text-cyber-accent ml-2">
                        {f.eventCount} events
                      </div>
                    </div>
                  </button>
                ))}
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

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
                <div className="text-xs text-slate-400">Days Since Creation</div>
                <div className="text-2xl font-bold text-slate-100">{stats.daysSincCreation || 0}</div>
              </div>
              <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
                <div className="text-xs text-slate-400">Status Changes</div>
                <div className="text-2xl font-bold text-slate-100">{stats.statusChanges}</div>
              </div>
              <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
                <div className="text-xs text-slate-400">Time Logged</div>
                <div className="text-2xl font-bold text-slate-100">{stats.timeLogs}</div>
              </div>
              <div className="p-3 bg-cyber-panel border border-cyber-border rounded-md">
                <div className="text-xs text-slate-400">Total Hours</div>
                <div className="text-2xl font-bold text-slate-100">{stats.totalHours}h</div>
              </div>
            </div>

            {/* Timeline */}
            <div className="space-y-3 max-h-96 overflow-y-auto">
              <div className="text-xs font-semibold text-slate-400 mb-3">Event Timeline</div>
              {history.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-4">No events recorded</div>
              ) : (
                history.map((event, idx) => (
                  <div
                    key={idx}
                    className="border-l-2 border-cyber-border pl-4 pb-3 relative"
                  >
                    <div className="absolute -left-3 top-1 w-4 h-4 rounded-full bg-cyber-accent border-2 border-cyber-bg" />

                    <button
                      onClick={() => {
                        const newSet = new Set(expanded)
                        if (newSet.has(idx)) newSet.delete(idx)
                        else newSet.add(idx)
                        setExpanded(newSet)
                      }}
                      className="w-full text-left hover:bg-cyber-panel/50 p-2 rounded transition-colors group"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-lg">{typeLabels[event.type] || '●'}</span>
                            <div>
                              <div className="text-sm font-medium text-slate-100">{event.label}</div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {formatDate(event.timestamp)}
                              </div>
                            </div>
                          </div>
                        </div>
                        {expanded.has(idx) ? (
                          <ChevronUp size={14} className="text-slate-500 shrink-0" />
                        ) : (
                          <ChevronDown size={14} className="text-slate-500 shrink-0" />
                        )}
                      </div>

                      {expanded.has(idx) && (
                        <div className="mt-2 ml-8 p-2 bg-cyber-bg rounded text-xs text-slate-300">
                          {event.details}
                        </div>
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* History stats overview */}
      {findings.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-200 mb-3">Portfolio Activity</h3>
          <div className="space-y-2">
            <div className="p-2 bg-cyber-panel border border-cyber-border/50 rounded-md flex items-center justify-between">
              <span className="text-xs text-slate-300">Total Findings Tracked</span>
              <span className="text-sm font-bold text-slate-100">{findingsWithHistory.length}</span>
            </div>
            <div className="p-2 bg-cyber-panel border border-cyber-border/50 rounded-md flex items-center justify-between">
              <span className="text-xs text-slate-300">Total Events</span>
              <span className="text-sm font-bold text-slate-100">
                {findingsWithHistory.reduce((sum, f) => sum + f.eventCount, 0)}
              </span>
            </div>
            <div className="p-2 bg-cyber-panel border border-cyber-border/50 rounded-md flex items-center justify-between">
              <span className="text-xs text-slate-300">Total Hours Tracked</span>
              <span className="text-sm font-bold text-slate-100">
                {(findings.reduce((sum, f) => {
                  return sum + ((f.timeLog || []).reduce((s, e) => s + e.hours, 0))
                }, 0)).toFixed(1)}h
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
