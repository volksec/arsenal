import { useState, useMemo } from 'react'
import { ClipboardList, Check, ChevronDown, ChevronRight, RotateCcw, Plus, Trash2 } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'

const METHODOLOGIES = [
  {
    id: 'owasp-web',
    name: 'OWASP Web App Testing',
    description: 'OWASP Testing Guide v4.2 — comprehensive web application security testing',
    color: '#f97316',
    categories: [
      {
        name: 'Information Gathering',
        items: [
          'Fingerprint Web Server',
          'Enumerate Application Entry Points',
          'Identify Application Architecture',
          'Enumerate Web Application Framework/Technologies',
          'Enumerate Infrastructure and Admin Interfaces',
          'Test for File Extensions Handling',
          'Map Execution Paths Through Application',
          'Fingerprint Web Application Framework',
          'Enumerate Users',
          'Review Web Application Content',
        ]
      },
      {
        name: 'Configuration & Deployment',
        items: [
          'Test Network/Infrastructure Configuration',
          'Test Application Platform Configuration',
          'Test File Extension Handling',
          'Test HTTP Methods',
          'Test HTTP Strict Transport Security',
          'Test RIA Cross Domain Policy',
          'Test File Permission',
          'Test for Subdomain Takeover',
          'Test for Cloud Storage',
        ]
      },
      {
        name: 'Authentication',
        items: [
          'Test for Credentials Transported over Encrypted Channel',
          'Test for Default Credentials',
          'Test for Account Lockout Mechanism',
          'Test for Bypassing Authentication Schema',
          'Test for Vulnerable Remember Password',
          'Test for Browser Cache Weaknesses',
          'Test Password Policy',
          'Test for Weak Password Reset',
          'Test for Weak Password Change',
          'Test for Weaker Auth in Alt Channel',
          'Test Multi-Factor Authentication',
        ]
      },
      {
        name: 'Session Management',
        items: [
          'Test for Session Management Schema',
          'Test for Cookies Attributes',
          'Test for Session Fixation',
          'Test for Exposed Session Variables',
          'Test for CSRF',
          'Test for Logout Functionality',
          'Test Session Timeout',
          'Test for Session Puzzling',
          'Test for Session Hijacking',
          'Test for JSON Web Tokens',
        ]
      },
      {
        name: 'Authorization',
        items: [
          'Test Directory Traversal / File Include',
          'Test for Bypassing Authorization Schema',
          'Test for Privilege Escalation',
          'Test for Insecure Direct Object References (IDOR)',
          'Test for OAuth Weaknesses',
        ]
      },
      {
        name: 'Input Validation',
        items: [
          'Test for Reflected Cross Site Scripting (XSS)',
          'Test for Stored Cross Site Scripting (XSS)',
          'Test for DOM-based XSS',
          'Test for HTTP Verb Tampering',
          'Test for HTTP Parameter Pollution (HPP)',
          'Test for SQL Injection',
          'Test for LDAP Injection',
          'Test for XML Injection',
          'Test for SSI Injection',
          'Test for XPath Injection',
          'Test for IMAP/SMTP Injection',
          'Test for Code Injection',
          'Test for Command Injection',
          'Test for Buffer Overflow',
          'Test for Format String Injection',
          'Test for Incubated Vulnerability',
          'Test for HTTP Splitting/Smuggling',
          'Test for HTTP Incoming Requests',
          'Test for Open Redirect',
          'Test for SSRF',
          'Test for SSTI',
          'Test for Mass Assignment',
        ]
      },
      {
        name: 'Error Handling',
        items: [
          'Test for Improper Error Handling',
          'Test for Stack Traces',
        ]
      },
      {
        name: 'Cryptography',
        items: [
          'Test for Weak Transport Layer Security',
          'Test for Padding Oracle',
          'Test for Sensitive Information Sent via Unencrypted Channels',
          'Test for Weak Encryption',
        ]
      },
      {
        name: 'Business Logic',
        items: [
          'Test Business Logic Data Validation',
          'Test Ability to Forge Requests',
          'Test Integrity Checks',
          'Test for Process Timing',
          'Test Number of Times Function Can be Used',
          'Test for Function Usage Limits',
          'Test for Circumventing Workflow',
          'Test Defenses Against Application Misuse',
          'Test for Upload of Unexpected File Types',
          'Test for Upload of Malicious Files',
          'Test for Account Access/Account Update Functions',
        ]
      },
      {
        name: 'Client-Side',
        items: [
          'Test for DOM-based XSS',
          'Test for JavaScript Execution',
          'Test for HTML Injection',
          'Test for Client-Side URL Redirect',
          'Test for CSS Injection',
          'Test for Client-Side Resource Manipulation',
          'Test Cross Origin Resource Sharing',
          'Test for Clickjacking',
          'Test WebSockets',
          'Test Web Messaging',
          'Test Browser Storage',
          'Test for Cross-Site Script Inclusion (XSSI)',
        ]
      },
    ]
  },
  {
    id: 'owasp-api',
    name: 'OWASP API Security',
    description: 'OWASP API Security Top 10 testing methodology',
    color: '#6366f1',
    categories: [
      {
        name: 'Broken Object Level Authorization',
        items: [
          'Test for BOLA with predictable IDs',
          'Test for BOLA with UUIDs',
          'Test for horizontal privilege escalation',
          'Test all CRUD operations with foreign IDs',
          'Test nested resource access',
        ]
      },
      {
        name: 'Broken Authentication',
        items: [
          'Test for weak passwords',
          'Test for credential stuffing',
          'Test rate limiting on auth endpoints',
          'Test token expiration',
          'Test token revocation',
          'Test JWT weak secret',
          'Test JWT algorithm confusion (alg:none)',
          'Test OAuth flows',
          'Test API key rotation',
        ]
      },
      {
        name: 'Broken Object Property Authorization',
        items: [
          'Test for mass assignment (BOPLA)',
          'Test for excessive data exposure',
          'Review all object properties returned',
          'Test for hidden/undocumented fields',
        ]
      },
      {
        name: 'Unrestricted Resource Consumption',
        items: [
          'Test rate limiting',
          'Test pagination limits',
          'Test large payload uploads',
          'Test slow API attacks (no timeouts)',
          'Test batch operation limits',
        ]
      },
      {
        name: 'Broken Function Level Authorization',
        items: [
          'Test admin endpoints with regular user tokens',
          'Test HTTP method manipulation (GET→POST→PUT→DELETE)',
          'Test hidden admin endpoints',
          'Test function-level access controls',
        ]
      },
      {
        name: 'Server-Side Request Forgery (SSRF)',
        items: [
          'Test all URL input parameters',
          'Test webhook URLs',
          'Test import/export features with URLs',
          'Test file fetch operations',
          'Test cloud metadata endpoint access',
        ]
      },
      {
        name: 'Security Misconfiguration',
        items: [
          'Check CORS policy',
          'Check error messages for info disclosure',
          'Check HTTP security headers',
          'Check TLS configuration',
          'Check for debug endpoints',
          'Check for default credentials',
          'Check for verbose error messages',
        ]
      },
      {
        name: 'Injection',
        items: [
          'Test for SQL Injection',
          'Test for NoSQL Injection',
          'Test for Command Injection',
          'Test for GraphQL Injection',
          'Test for XML Injection',
          'Test for LDAP Injection',
        ]
      },
      {
        name: 'Improper Inventory Management',
        items: [
          'Map all API versions',
          'Identify deprecated endpoints',
          'Test old API versions for vulnerabilities',
          'Review API documentation vs. actual behavior',
          'Check for undocumented endpoints',
        ]
      },
      {
        name: 'Unsafe Consumption of APIs',
        items: [
          'Review third-party API integrations',
          'Test for input validation from third-party data',
          'Check for open redirects via API data',
          'Test webhook validation',
        ]
      },
    ]
  },
  {
    id: 'network',
    name: 'Network Pentest',
    description: 'Internal & external network penetration testing methodology',
    color: '#22c55e',
    categories: [
      {
        name: 'Reconnaissance',
        items: [
          'OSINT — passive information gathering',
          'DNS enumeration (subdomains, records)',
          'ASN and IP range enumeration',
          'Shodan/Censys search for exposed services',
          'Email harvesting',
          'Social media profiling',
        ]
      },
      {
        name: 'Network Scanning',
        items: [
          'Host discovery (ping sweep)',
          'Port scanning (Nmap TCP SYN)',
          'Service version detection',
          'OS fingerprinting',
          'UDP port scanning',
          'Banner grabbing',
          'SNMP enumeration',
          'SMB enumeration',
          'LDAP enumeration',
          'NetBIOS enumeration',
        ]
      },
      {
        name: 'Vulnerability Assessment',
        items: [
          'Run Nessus/OpenVAS scan',
          'Run Nuclei templates',
          'Check for known CVEs in discovered services',
          'Test for default credentials',
          'Check SSL/TLS configuration',
          'Check for EternalBlue (MS17-010)',
          'Check for BlueKeep (CVE-2019-0708)',
          'Check for PrintNightmare',
          'Check for ZeroLogon',
        ]
      },
      {
        name: 'Exploitation',
        items: [
          'Test exploitable vulnerabilities in scope',
          'Password spraying against AD',
          'Kerberoasting',
          'AS-REP Roasting',
          'Pass-the-Hash attacks',
          'NTLM relay attacks',
          'IPv6 attacks (mitm6)',
          'LLMNR/NBT-NS poisoning',
        ]
      },
      {
        name: 'Post-Exploitation',
        items: [
          'Local privilege escalation',
          'Credential dumping (LSASS, SAM, NTDS)',
          'Network share enumeration',
          'Lateral movement',
          'Domain controller compromise',
          'Persistence mechanisms',
          'Data exfiltration test',
          'Clean up and restore',
        ]
      },
      {
        name: 'Reporting',
        items: [
          'Document all findings with evidence',
          'Map attack path from initial access to objective',
          'Assign CVSS scores',
          'Write executive summary',
          'Provide remediation recommendations',
        ]
      },
    ]
  },
  {
    id: 'cloud-aws',
    name: 'Cloud (AWS) Security',
    description: 'AWS cloud environment security assessment checklist',
    color: '#f59e0b',
    categories: [
      {
        name: 'IAM',
        items: [
          'Check root account MFA',
          'Check IAM user MFA',
          'Check for over-permissive IAM policies',
          'Check for inline vs managed policies',
          'Check for unused IAM users/roles',
          'Check password policy',
          'Check access key rotation',
          'Check for privilege escalation paths',
          'Test for confused deputy',
        ]
      },
      {
        name: 'S3',
        items: [
          'Check for public buckets',
          'Check bucket policies',
          'Check ACLs',
          'Check for S3 bucket takeover',
          'Check bucket logging',
          'Check for sensitive data exposure',
          'Check versioning configuration',
          'Check server-side encryption',
          'Test pre-signed URL policies',
        ]
      },
      {
        name: 'EC2',
        items: [
          'Check security group rules (0.0.0.0/0)',
          'Check for IMDSv1 usage (SSRF risk)',
          'Check for public snapshots',
          'Check EBS encryption',
          'Check for unpatched AMIs',
          'Check instance metadata service',
          'Check for sensitive data in user data scripts',
          'Check key pair management',
        ]
      },
      {
        name: 'Network',
        items: [
          'Check VPC flow logs enabled',
          'Check VPC peering configurations',
          'Check NACLs',
          'Check for exposed admin services (22, 3389)',
          'Check for internet-facing resources',
          'Check WAF configuration',
          'Check CloudFront security settings',
        ]
      },
      {
        name: 'Logging & Monitoring',
        items: [
          'Check CloudTrail enabled in all regions',
          'Check CloudTrail log file validation',
          'Check Config enabled',
          'Check GuardDuty enabled',
          'Check SecurityHub findings',
          'Check CloudWatch alarms',
          'Check VPC flow logs',
        ]
      },
      {
        name: 'Serverless & Containers',
        items: [
          'Check Lambda execution roles (over-permissive)',
          'Check Lambda environment variables for secrets',
          'Check ECR image scanning',
          'Check ECS task role permissions',
          'Check EKS RBAC configuration',
          'Check for public ECR repositories',
        ]
      },
    ]
  },
  {
    id: 'mobile-android',
    name: 'Mobile (Android)',
    description: 'OWASP MAS — Android mobile app security testing',
    color: '#a855f7',
    categories: [
      {
        name: 'Architecture & Design',
        items: [
          'Identify app components (activities, services, receivers)',
          'Review AndroidManifest.xml',
          'Check exported components',
          'Check custom permissions',
          'Check app backup configuration',
          'Review network_security_config.xml',
        ]
      },
      {
        name: 'Data Storage',
        items: [
          'Check SharedPreferences for sensitive data',
          'Check SQLite databases',
          'Check external storage usage',
          'Check logs for sensitive data',
          'Check clipboard for sensitive data',
          'Test for sensitive data in backups',
          'Check Keystore usage',
          'Check for hardcoded secrets in APK',
        ]
      },
      {
        name: 'Cryptography',
        items: [
          'Check for custom cryptography',
          'Check key management',
          'Check for weak algorithms (MD5, SHA1, DES)',
          'Check IV/nonce randomness',
          'Check certificate pinning implementation',
        ]
      },
      {
        name: 'Authentication',
        items: [
          'Test biometric authentication',
          'Test password policy',
          'Test session management',
          'Test for insecure token storage',
          'Test account lockout',
          'Test 2FA implementation',
        ]
      },
      {
        name: 'Network',
        items: [
          'Check TLS configuration',
          'Test certificate validation',
          'Test for MITM vulnerability',
          'Check for cleartext traffic',
          'Check for traffic to unexpected endpoints',
          'Test API authentication',
        ]
      },
      {
        name: 'Platform Interaction',
        items: [
          'Test deeplink handling',
          'Check intent handling for injection',
          'Test WebView JavaScript interfaces',
          'Check for fragment injection',
          'Test content provider permissions',
          'Check clipboard access',
        ]
      },
      {
        name: 'Code Quality',
        items: [
          'Check for debug build',
          'Check for test code in release build',
          'Check proguard/R8 configuration',
          'Check for root detection',
          'Check for emulator detection',
          'Decompile and review sensitive logic',
        ]
      },
    ]
  },
]

function progressPercent(checked, total) {
  if (!total) return 0
  return Math.round((checked / total) * 100)
}

export default function MethodologyChecklists() {
  const [progress, setProgress] = useLocalStorage('pa::methodology-progress', {})
  const [selected, setSelected] = useState(METHODOLOGIES[0].id)
  const [expandedCat, setExpandedCat] = useState(null)
  const [projectTag, setProjectTag] = useState('')
  const [showTagInput, setShowTagInput] = useState(false)
  const [tags] = useLocalStorage('pa::methodology-tags', [])
  const [savedTags, setSavedTags] = useLocalStorage('pa::methodology-tags', [])

  const methodology = METHODOLOGIES.find(m => m.id === selected)
  const key = (tag) => `${selected}::${tag || '__default__'}`

  const currentProgress = progress[key(projectTag)] || {}

  const totalItems = methodology.categories.reduce((sum, c) => sum + c.items.length, 0)
  const checkedItems = Object.values(currentProgress).filter(Boolean).length
  const percent = progressPercent(checkedItems, totalItems)

  const handleToggle = (catName, item) => {
    const itemKey = `${catName}::${item}`
    const k = key(projectTag)
    setProgress({
      ...progress,
      [k]: {
        ...(progress[k] || {}),
        [itemKey]: !currentProgress[itemKey]
      }
    })
  }

  const handleReset = () => {
    const k = key(projectTag)
    const { [k]: _, ...rest } = progress
    setProgress(rest)
  }

  const handleAddTag = () => {
    const tag = projectTag.trim()
    if (tag && !savedTags.includes(tag)) {
      setSavedTags([...savedTags, tag])
    }
    setShowTagInput(false)
  }

  const handleRemoveTag = (tag) => {
    setSavedTags(savedTags.filter(t => t !== tag))
    if (projectTag === tag) setProjectTag('')
  }

  const tagStats = useMemo(() => {
    return savedTags.map(tag => {
      const k = key(tag)
      const p = progress[k] || {}
      const checked = Object.values(p).filter(Boolean).length
      return { tag, checked, percent: progressPercent(checked, totalItems) }
    })
  }, [savedTags, progress, selected, totalItems])

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <ClipboardList size={18} className="text-cyber-accent" />
          <h2 className="text-sm font-semibold text-slate-200">Methodology Checklists</h2>
        </div>

        <div className="flex flex-wrap gap-2 mb-5">
          {METHODOLOGIES.map(m => (
            <button
              key={m.id}
              onClick={() => { setSelected(m.id); setExpandedCat(null) }}
              className={`px-3 py-1.5 text-xs rounded-md border transition-colors ${
                selected === m.id
                  ? 'border-cyber-accent bg-cyber-accent/10 text-cyber-accent'
                  : 'border-cyber-border text-slate-400 hover:border-cyber-accent/30'
              }`}
            >
              {m.name}
            </button>
          ))}
        </div>

        <div className="mb-5 p-3 bg-cyber-panel border border-cyber-border rounded-md">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-slate-400">{methodology.description}</span>
            <span className="text-xs font-mono text-cyber-accent">{percent}%</span>
          </div>
          <div className="w-full h-1.5 bg-cyber-bg rounded-full overflow-hidden">
            <div
              className="h-full bg-cyber-accent rounded-full transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="text-[10px] text-slate-500 mt-1">{checkedItems} / {totalItems} items completed</div>
        </div>

        <div className="mb-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs text-slate-400">Project / Target:</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setProjectTag('')}
                className={`px-2 py-0.5 text-[10px] rounded-md border transition-colors ${
                  projectTag === ''
                    ? 'border-cyber-accent bg-cyber-accent/10 text-cyber-accent'
                    : 'border-cyber-border text-slate-400 hover:border-cyber-accent/30'
                }`}
              >
                Default
              </button>
              {savedTags.map(tag => (
                <div key={tag} className="flex items-center gap-0.5">
                  <button
                    onClick={() => setProjectTag(tag)}
                    className={`px-2 py-0.5 text-[10px] rounded-l-md border-y border-l transition-colors ${
                      projectTag === tag
                        ? 'border-cyber-accent bg-cyber-accent/10 text-cyber-accent'
                        : 'border-cyber-border text-slate-400 hover:border-cyber-accent/30'
                    }`}
                  >
                    {tag}
                  </button>
                  <button
                    onClick={() => handleRemoveTag(tag)}
                    className="px-1 py-0.5 text-[10px] rounded-r-md border-y border-r border-cyber-border text-slate-600 hover:text-red-400 hover:border-red-500/30 transition-colors"
                  >
                    <Trash2 size={9} />
                  </button>
                </div>
              ))}
              {showTagInput ? (
                <div className="flex items-center gap-1">
                  <input
                    autoFocus
                    placeholder="Project name..."
                    className="bg-cyber-bg border border-cyber-border rounded px-2 py-0.5 text-[10px] text-slate-200 w-28"
                    onKeyDown={(e) => { if (e.key === 'Enter') handleAddTag(); if (e.key === 'Escape') setShowTagInput(false) }}
                    onChange={(e) => setProjectTag(e.target.value)}
                  />
                  <button onClick={handleAddTag} className="text-cyber-accent text-[10px]"><Check size={12} /></button>
                </div>
              ) : (
                <button
                  onClick={() => setShowTagInput(true)}
                  className="px-2 py-0.5 text-[10px] rounded-md border border-dashed border-cyber-border text-slate-500 hover:border-cyber-accent/50 hover:text-slate-300 transition-colors flex items-center gap-1"
                >
                  <Plus size={9} />
                  Add project
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end mb-3">
          <button
            onClick={handleReset}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-red-400 transition-colors"
          >
            <RotateCcw size={12} />
            Reset progress
          </button>
        </div>

        <div className="space-y-2">
          {methodology.categories.map((cat) => {
            const catChecked = cat.items.filter(item => currentProgress[`${cat.name}::${item}`]).length
            const catTotal = cat.items.length
            const catPercent = progressPercent(catChecked, catTotal)
            const isOpen = expandedCat === cat.name

            return (
              <div key={cat.name} className="border border-cyber-border rounded-md overflow-hidden">
                <button
                  onClick={() => setExpandedCat(isOpen ? null : cat.name)}
                  className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-cyber-panel transition-colors"
                >
                  <div className="flex items-center gap-2">
                    {isOpen ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
                    <span className="text-xs font-medium text-slate-200">{cat.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-20 h-1 bg-cyber-bg rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${catPercent}%`,
                          backgroundColor: catPercent === 100 ? '#22c55e' : 'var(--cyber-accent, #00ff88)'
                        }}
                      />
                    </div>
                    <span className={`text-[10px] ${catChecked === catTotal ? 'text-green-400' : 'text-slate-500'}`}>
                      {catChecked}/{catTotal}
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-cyber-border">
                    {cat.items.map((item) => {
                      const itemKey = `${cat.name}::${item}`
                      const checked = !!currentProgress[itemKey]
                      return (
                        <label
                          key={item}
                          className="flex items-center gap-3 px-4 py-2 hover:bg-cyber-panel/50 cursor-pointer transition-colors"
                        >
                          <div
                            onClick={() => handleToggle(cat.name, item)}
                            className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center transition-colors cursor-pointer ${
                              checked
                                ? 'bg-green-500/30 border-green-500'
                                : 'border-cyber-border hover:border-cyber-accent/50'
                            }`}
                          >
                            {checked && <Check size={10} className="text-green-400" />}
                          </div>
                          <span className={`text-xs transition-colors ${checked ? 'text-slate-500 line-through' : 'text-slate-300'}`}>
                            {item}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {savedTags.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-200 mb-3">Project Progress — {methodology.name}</h3>
          <div className="space-y-2">
            {[{ tag: '', label: 'Default' }, ...savedTags.map(t => ({ tag: t, label: t }))].map(({ tag, label }) => {
              const k = `${selected}::${tag || '__default__'}`
              const p = progress[k] || {}
              const checked = Object.values(p).filter(Boolean).length
              const pct = progressPercent(checked, totalItems)
              return (
                <div key={label} className="flex items-center gap-3">
                  <span className="text-xs text-slate-400 w-24 truncate">{label}</span>
                  <div className="flex-1 h-1.5 bg-cyber-panel rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: pct === 100 ? '#22c55e' : '#00ff88' }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 w-12 text-right">{pct}% ({checked}/{totalItems})</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
