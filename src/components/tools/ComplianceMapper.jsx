import { useState, useMemo } from 'react'
import { BookOpen, Plus, Trash2, CheckCircle2 } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'

const FRAMEWORKS = {
  owasp_top10: {
    name: 'OWASP Top 10 2024',
    items: [
      'A01: Broken Access Control',
      'A02: Cryptographic Failures',
      'A03: Injection',
      'A04: Insecure Design',
      'A05: Security Misconfiguration',
      'A06: Vulnerable and Outdated Components',
      'A07: Identification and Authentication Failures',
      'A08: Software and Data Integrity Failures',
      'A09: Logging and Monitoring Failures',
      'A10: Server-Side Request Forgery (SSRF)'
    ]
  },
  owasp_api: {
    name: 'OWASP API Top 10',
    items: [
      'API1: Broken Object Level Authorization',
      'API2: Broken Authentication',
      'API3: Broken Object Property Level Authorization',
      'API4: Unrestricted Resource Consumption',
      'API5: Broken Function Level Authorization',
      'API6: Unrestricted Access to Sensitive Business Flows',
      'API7: Server Side Request Forgery',
      'API8: Lack of Protection from Automated Attacks',
      'API9: Improper Inventory Management',
      'API10: Unsafe Consumption of APIs'
    ]
  },
  cwe: {
    name: 'CWE (Top 25)',
    items: [
      'CWE-79: Improper Neutralization of Input During Web Page Generation',
      'CWE-89: SQL Injection',
      'CWE-287: Improper Authentication',
      'CWE-352: Cross-Site Request Forgery',
      'CWE-434: Unrestricted Upload of File with Dangerous Type',
      'CWE-78: Improper Neutralization of Special Elements used in an OS Command',
      'CWE-416: Use After Free',
      'CWE-190: Integer Overflow or Wraparound',
      'CWE-22: Improper Limitation of a Pathname to a Restricted Directory',
      'CWE-476: NULL Pointer Dereference'
    ]
  },
  pci_dss: {
    name: 'PCI-DSS v4.0',
    items: [
      '1. Secure Network Architecture',
      '2. Strong Access Control Measures',
      '3. Protect Cardholder Data',
      '4. Protect Against Malware',
      '5. Maintain Secure Systems and Applications',
      '6. Develop and Maintain Secure Processes',
      '7. Restrict Access to Cardholder Data by Business Necessity',
      '8. Identify Users and Restrict Access',
      '9. Restrict Physical Access',
      '10. Log and Monitor Access'
    ]
  },
  nist: {
    name: 'NIST CSF',
    items: [
      'ID: Asset Management',
      'ID: Business Environment',
      'ID: Governance',
      'ID: Risk Assessment',
      'ID: Risk Management Strategy',
      'PR: Access Control',
      'PR: Asset Management',
      'PR: Business Continuity Planning',
      'PR: Secure Configuration Management',
      'PR: Supply Chain Risk Management',
      'DE: Anomalies and Events',
      'DE: Security Continuous Monitoring',
      'RS: Response Planning',
      'RS: Communications',
      'RC: Recovery Planning',
      'RC: Improvements'
    ]
  }
}

export default function ComplianceMapper() {
  const [findings, setFindings] = useLocalStorage('pa::findings', [])
  const [selectedFinding, setSelectedFinding] = useState(null)
  const [selectedFramework, setSelectedFramework] = useState('owasp_top10')
  const [saving, setSaving] = useState(false)

  const finding = useMemo(() =>
    findings.find(f => f.id === selectedFinding),
    [findings, selectedFinding]
  )

  const framework = FRAMEWORKS[selectedFramework]
  const compliance = finding?.compliance || {}

  const handleToggleMapping = (item) => {
    setSaving(true)
    const key = selectedFramework
    const current = compliance[key] || []
    const updated = current.includes(item)
      ? current.filter(i => i !== item)
      : [...current, item]

    const newCompliance = {
      ...compliance,
      [key]: updated
    }

    setFindings(findings.map(f =>
      f.id === selectedFinding
        ? { ...f, compliance: newCompliance, updatedAt: new Date().toISOString() }
        : f
    ))
    setTimeout(() => setSaving(false), 300)
  }

  const mappedItems = useMemo(() => {
    if (!finding) return []
    const key = selectedFramework
    return compliance[key] || []
  }, [finding, compliance, selectedFramework])

  const mappingStats = useMemo(() => {
    if (!finding) return {}
    const stats = {}
    Object.entries(FRAMEWORKS).forEach(([key, fw]) => {
      const mapped = (compliance[key] || []).length
      stats[key] = { mapped, total: fw.items.length }
    })
    return stats
  }, [finding, compliance])

  const unmappedFindings = useMemo(() => {
    return findings.filter(f => !f.compliance || Object.keys(f.compliance).length === 0)
  }, [findings])

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <BookOpen size={18} className="text-cyber-accent" />
          <h2 className="text-sm font-semibold text-slate-200">Compliance Mapper</h2>
        </div>

        {!selectedFinding ? (
          <div className="space-y-3">
            <div className="text-xs text-slate-400 mb-4">
              Map findings to compliance frameworks for regulatory reporting
            </div>

            <div className="space-y-2">
              {findings.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-sm">
                  No findings to map
                </div>
              ) : (
                findings.map(f => {
                  const mappedCount = Object.values(f.compliance || {})
                    .reduce((sum, items) => sum + items.length, 0)
                  return (
                    <div
                      key={f.id}
                      onClick={() => setSelectedFinding(f.id)}
                      className="p-3 bg-cyber-panel border border-cyber-border rounded-md cursor-pointer hover:border-cyber-accent/40 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-slate-100 truncate">{f.title}</div>
                          <div className="text-xs text-slate-500 mt-1">{f.affectedComponent}</div>
                        </div>
                        <div className="text-xs font-semibold text-cyber-accent ml-2">
                          {mappedCount > 0 && (
                            <div className="flex items-center gap-1">
                              <CheckCircle2 size={12} />
                              {mappedCount}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {unmappedFindings.length > 0 && (
              <div className="mt-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-md">
                <div className="text-xs text-yellow-300">
                  <strong>{unmappedFindings.length}</strong> finding{unmappedFindings.length !== 1 ? 's' : ''} not yet mapped to compliance frameworks
                </div>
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

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 mb-4">
              {Object.entries(FRAMEWORKS).map(([key, fw]) => {
                const stat = mappingStats[key]
                return (
                  <button
                    key={key}
                    onClick={() => setSelectedFramework(key)}
                    className={`p-3 rounded-md border transition-colors text-left ${
                      selectedFramework === key
                        ? 'border-cyber-accent bg-cyber-accent/10'
                        : 'border-cyber-border hover:border-cyber-accent/30'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-100 truncate">{fw.name}</div>
                    {stat && (
                      <div className="text-[10px] text-cyber-accent mt-1">
                        {stat.mapped} / {stat.total} mapped
                      </div>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {framework.items.map(item => (
                <button
                  key={item}
                  onClick={() => handleToggleMapping(item)}
                  disabled={saving}
                  className={`w-full p-3 text-left rounded-md border transition-colors ${
                    mappedItems.includes(item)
                      ? 'border-cyber-accent bg-cyber-accent/10'
                      : 'border-cyber-border hover:border-cyber-accent/30 bg-cyber-panel/50'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div className={`w-4 h-4 rounded border ${
                      mappedItems.includes(item)
                        ? 'bg-cyber-accent border-cyber-accent'
                        : 'border-cyber-border mt-0.5'
                    } flex-shrink-0 flex items-center justify-center`}>
                      {mappedItems.includes(item) && (
                        <CheckCircle2 size={14} className="text-cyber-bg" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-slate-100">{item}</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-400 text-center pt-4">
              {mappedItems.length} / {framework.items.length} items mapped
            </div>
          </div>
        )}
      </div>

      {selectedFinding && finding && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-200 mb-3">Compliance Summary</h3>
          <div className="space-y-2">
            {Object.entries(FRAMEWORKS).map(([key, fw]) => {
              const items = compliance[key] || []
              return items.length > 0 && (
                <div key={key} className="p-3 bg-cyber-panel border border-cyber-border/50 rounded-md">
                  <div className="text-xs font-semibold text-slate-300 mb-2">{fw.name}</div>
                  <div className="space-y-1">
                    {items.map(item => (
                      <div key={item} className="text-xs text-slate-400 flex items-center gap-2">
                        <CheckCircle2 size={10} className="text-cyber-accent flex-shrink-0" />
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
