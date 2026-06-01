import { useState, useMemo } from 'react'
import { FileText, Download, Eye, Copy, Check } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'
import { SEVERITY, STATUS, formatDate } from '../../lib/utils.js'

const TEMPLATES = {
  executive: {
    name: 'Executive Summary',
    desc: 'High-level overview for stakeholders'
  },
  detailed: {
    name: 'Detailed Report',
    desc: 'Complete findings with technical details'
  },
  cvss: {
    name: 'CVSS-Focused',
    desc: 'Emphasizes severity and risk scoring'
  },
  remediation: {
    name: 'Remediation Guide',
    desc: 'Actionable steps and timeline'
  }
}

function generateExecutiveSummary(findings, filters = {}) {
  const filtered = applyFilters(findings, filters)
  const critical = filtered.filter(f => f.severity === 'critical').length
  const high = filtered.filter(f => f.severity === 'high').length
  const resolved = filtered.filter(f => f.status === 'resolved').length

  return `# Executive Summary

## Engagement Overview
- Total Findings: ${filtered.length}
- Critical: ${critical}
- High: ${high}
- Resolved: ${resolved}
- Resolution Rate: ${filtered.length > 0 ? Math.round((resolved / filtered.length) * 100) : 0}%

## Risk Assessment
${critical > 0 ? `⚠️ **Critical Issues**: ${critical} critical vulnerabilities require immediate attention.` : '✓ No critical vulnerabilities detected.'}
${high > 0 ? `⚠️ **High Risk**: ${high} high-severity findings need to be addressed.` : ''}

## Top Vulnerabilities
${filtered.slice(0, 5).map(f => `- **${f.title}** [${f.severity.toUpperCase()}] in ${f.affectedComponent}`).join('\n')}

---
Generated: ${new Date().toLocaleString()}
`
}

function generateDetailedReport(findings, filters = {}) {
  const filtered = applyFilters(findings, filters)
  const byType = {}
  filtered.forEach(f => {
    byType[f.type || 'Other'] = (byType[f.type || 'Other'] || 0) + 1
  })

  return `# Detailed Security Assessment Report

## Executive Summary
- Total Findings: ${filtered.length}
- Assessment Date: ${new Date().toLocaleDateString()}
- Engagement Status: In Progress

## Findings by Type
${Object.entries(byType).map(([type, count]) => `- ${type}: ${count} finding${count !== 1 ? 's' : ''}`).join('\n')}

## Detailed Findings

${filtered.map((f, i) => `### ${i + 1}. ${f.title}

**Severity**: ${f.severity.toUpperCase()}
**Status**: ${f.status}
**Component**: ${f.affectedComponent}
${f.targetName ? `**Target**: ${f.targetName}` : ''}

**Description**:
${f.description || 'N/A'}

**Impact**:
${f.impact || 'Not specified'}

**Remediation**:
${f.remediation || 'No remediation steps provided'}

**Labels**: ${f.labels?.join(', ') || 'None'}

---
`).join('\n')}

---
Generated: ${new Date().toLocaleString()}
`
}

function generateCvssReport(findings, filters = {}) {
  const filtered = applyFilters(findings, filters)
  const bySeverity = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0
  }
  filtered.forEach(f => {
    if (bySeverity.hasOwnProperty(f.severity)) {
      bySeverity[f.severity]++
    }
  })

  const totalScore = filtered.reduce((sum, f) => {
    const scores = { critical: 10, high: 6, medium: 3, low: 1, info: 0.25 }
    return sum + (scores[f.severity] || 1)
  }, 0)

  return `# CVSS-Focused Risk Report

## Risk Summary
- Total Risk Score: ${totalScore.toFixed(1)}
- Average Severity: ${(totalScore / filtered.length).toFixed(2)}
- Total Findings: ${filtered.length}

## Severity Distribution
- Critical: ${bySeverity.critical} findings
- High: ${bySeverity.high} findings
- Medium: ${bySeverity.medium} findings
- Low: ${bySeverity.low} findings
- Info: ${bySeverity.info} findings

## Critical Issues (CVSS ≥ 9.0)
${filtered.filter(f => f.severity === 'critical').map(f => `- **${f.title}** - ${f.affectedComponent}`).join('\n') || 'None'}

## High Severity Issues (CVSS 7.0-8.9)
${filtered.filter(f => f.severity === 'high').map(f => `- **${f.title}** - ${f.affectedComponent}`).join('\n') || 'None'}

## Risk Mitigation Priority
1. Address all critical findings immediately
2. Resolve high-severity issues within 7 days
3. Plan medium-severity remediation within 30 days
4. Low and info-level items can be batched

---
Generated: ${new Date().toLocaleString()}
`
}

function generateRemediationGuide(findings, filters = {}) {
  const filtered = applyFilters(findings, filters)
    .filter(f => f.status !== 'resolved')
    .sort((a, b) => {
      const severity = { critical: 0, high: 1, medium: 2, low: 3, info: 4 }
      return (severity[a.severity] || 5) - (severity[b.severity] || 5)
    })

  return `# Remediation Action Plan

## Quick Reference
- Total Open Issues: ${filtered.length}
- Urgent (Critical/High): ${filtered.filter(f => ['critical', 'high'].includes(f.severity)).length}
- Recommended Timeline: ${filtered.filter(f => f.severity === 'critical').length > 0 ? '7 days for critical, 30 days for others' : '30 days'}

## Remediation Tasks

${filtered.map((f, i) => `### Task ${i + 1}: ${f.title}
**Priority**: ${f.severity.toUpperCase()}
**Component**: ${f.affectedComponent}
**Deadline**: ${f.dueDate ? formatDate(f.dueDate) : 'Not set'}

**Recommended Steps**:
${f.remediation || '1. Review the vulnerability details\n2. Implement fix in development\n3. Test thoroughly\n4. Deploy to production\n5. Verify remediation'}

**Success Criteria**:
- Vulnerability is no longer reproducible
- Security control is properly implemented
- Testing confirms the issue is resolved

---
`).join('\n')}

## Overall Timeline
- **Week 1**: Complete all critical findings
- **Week 2-3**: Address high-severity issues
- **Week 4+**: Remediate medium and low findings

---
Generated: ${new Date().toLocaleString()}
`
}

function applyFilters(findings, filters) {
  return findings.filter(f => {
    if (filters.severity && f.severity !== filters.severity) return false
    if (filters.status && f.status !== filters.status) return false
    if (filters.target && f.targetName !== filters.target) return false
    return true
  })
}

export default function ReportGenerator() {
  const [findings] = useLocalStorage('pa::findings', [])
  const [template, setTemplate] = useState('executive')
  const [filters, setFilters] = useState({ severity: '', status: '', target: '' })
  const [copied, setCopied] = useState(false)
  const [preview, setPreview] = useState(true)

  const report = useMemo(() => {
    if (template === 'executive') return generateExecutiveSummary(findings, filters)
    if (template === 'detailed') return generateDetailedReport(findings, filters)
    if (template === 'cvss') return generateCvssReport(findings, filters)
    if (template === 'remediation') return generateRemediationGuide(findings, filters)
    return ''
  }, [template, findings, filters])

  const handleCopy = () => {
    navigator.clipboard.writeText(report)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownload = (format) => {
    let content = report
    let filename = `report-${Date.now()}`
    let type = 'text/plain'

    if (format === 'md') {
      filename += '.md'
      type = 'text/markdown'
    } else if (format === 'html') {
      filename += '.html'
      type = 'text/html'
      content = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${TEMPLATES[template].name}</title>
  <style>
    body { font-family: system-ui; line-height: 1.6; max-width: 900px; margin: 40px auto; color: #333; }
    h1 { color: #1a1a1a; border-bottom: 3px solid #0891b2; padding-bottom: 10px; }
    h2 { color: #0891b2; margin-top: 30px; }
    h3 { color: #0369a1; }
    .critical { color: #dc2626; font-weight: bold; }
    .high { color: #ea580c; font-weight: bold; }
    .medium { color: #eab308; }
    .low { color: #0284c7; }
    pre { background: #f3f4f6; padding: 15px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    td, th { border: 1px solid #e5e7eb; padding: 10px; text-align: left; }
    th { background: #f3f4f6; font-weight: bold; }
    .timestamp { color: #6b7280; font-size: 0.9em; margin-top: 40px; }
  </style>
</head>
<body>
  <div style="white-space: pre-wrap; font-family: system-ui;">${content.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
  <div class="timestamp">Generated: ${new Date().toLocaleString()}</div>
</body>
</html>`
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
  }

  const severities = [...new Set(findings.map(f => f.severity))]
  const statuses = [...new Set(findings.map(f => f.status))]
  const targets = [...new Set(findings.map(f => f.targetName).filter(Boolean))]

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <FileText size={18} className="text-cyber-accent" />
          <h2 className="text-sm font-semibold text-slate-200">Report Generator</h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-6">
          {Object.entries(TEMPLATES).map(([key, tmpl]) => (
            <button
              key={key}
              onClick={() => setTemplate(key)}
              className={`p-3 rounded-md border transition-colors text-left ${
                template === key
                  ? 'border-cyber-accent bg-cyber-accent/10'
                  : 'border-cyber-border hover:border-cyber-accent/30'
              }`}
            >
              <div className="text-xs font-semibold text-slate-100">{tmpl.name}</div>
              <div className="text-[10px] text-slate-500 mt-1">{tmpl.desc}</div>
            </button>
          ))}
        </div>

        <div className="mb-4 p-4 bg-cyber-panel border border-cyber-border rounded-md">
          <div className="text-xs font-semibold text-slate-300 mb-3">Filters</div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Severity</label>
              <select
                value={filters.severity}
                onChange={(e) => setFilters({ ...filters, severity: e.target.value })}
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200"
              >
                <option value="">All severities</option>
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
                <option value="">All statuses</option>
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
                <option value="">All targets</option>
                {targets.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setPreview(!preview)}
            className="btn-ghost flex items-center gap-2 flex-1"
          >
            <Eye size={14} />
            {preview ? 'Hide' : 'Show'} Preview
          </button>
          <button
            onClick={handleCopy}
            className="btn-ghost flex items-center gap-2"
          >
            {copied ? (
              <>
                <Check size={14} className="text-green-400" />
                Copied
              </>
            ) : (
              <>
                <Copy size={14} />
                Copy
              </>
            )}
          </button>
          <button onClick={() => handleDownload('md')} className="btn-primary text-xs flex items-center gap-1">
            <Download size={12} />
            MD
          </button>
          <button onClick={() => handleDownload('html')} className="btn-primary text-xs flex items-center gap-1">
            <Download size={12} />
            HTML
          </button>
        </div>

        {preview && (
          <div className="bg-cyber-bg border border-cyber-border rounded-md p-4 text-xs text-slate-300 max-h-96 overflow-y-auto whitespace-pre-wrap font-mono">
            {report}
          </div>
        )}
      </div>
    </div>
  )
}
