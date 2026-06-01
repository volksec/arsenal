import { useState, useMemo } from 'react'
import { Shield, ChevronDown, ChevronRight, Link2, X, Check } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'

const TACTICS = [
  {
    id: 'TA0043', name: 'Reconnaissance', color: '#6366f1',
    techniques: [
      { id: 'T1595', name: 'Active Scanning' },
      { id: 'T1592', name: 'Gather Victim Host Info' },
      { id: 'T1589', name: 'Gather Victim Identity Info' },
      { id: 'T1590', name: 'Gather Victim Network Info' },
      { id: 'T1591', name: 'Gather Victim Org Info' },
      { id: 'T1598', name: 'Phishing for Info' },
      { id: 'T1597', name: 'Search Closed Sources' },
      { id: 'T1596', name: 'Search Open Technical Databases' },
      { id: 'T1593', name: 'Search Open Websites/Domains' },
      { id: 'T1594', name: 'Search Victim-Owned Websites' },
    ]
  },
  {
    id: 'TA0042', name: 'Resource Development', color: '#8b5cf6',
    techniques: [
      { id: 'T1583', name: 'Acquire Infrastructure' },
      { id: 'T1586', name: 'Compromise Accounts' },
      { id: 'T1584', name: 'Compromise Infrastructure' },
      { id: 'T1587', name: 'Develop Capabilities' },
      { id: 'T1585', name: 'Establish Accounts' },
      { id: 'T1588', name: 'Obtain Capabilities' },
      { id: 'T1608', name: 'Stage Capabilities' },
    ]
  },
  {
    id: 'TA0001', name: 'Initial Access', color: '#ec4899',
    techniques: [
      { id: 'T1659', name: 'Content Injection' },
      { id: 'T1189', name: 'Drive-by Compromise' },
      { id: 'T1190', name: 'Exploit Public-Facing Application' },
      { id: 'T1133', name: 'External Remote Services' },
      { id: 'T1200', name: 'Hardware Additions' },
      { id: 'T1566', name: 'Phishing' },
      { id: 'T1091', name: 'Replication Through Removable Media' },
      { id: 'T1195', name: 'Supply Chain Compromise' },
      { id: 'T1199', name: 'Trusted Relationship' },
      { id: 'T1078', name: 'Valid Accounts' },
    ]
  },
  {
    id: 'TA0002', name: 'Execution', color: '#f97316',
    techniques: [
      { id: 'T1059', name: 'Command and Scripting Interpreter' },
      { id: 'T1609', name: 'Container Administration Command' },
      { id: 'T1203', name: 'Exploitation for Client Execution' },
      { id: 'T1559', name: 'Inter-Process Communication' },
      { id: 'T1106', name: 'Native API' },
      { id: 'T1053', name: 'Scheduled Task/Job' },
      { id: 'T1129', name: 'Shared Modules' },
      { id: 'T1072', name: 'Software Deployment Tools' },
      { id: 'T1569', name: 'System Services' },
      { id: 'T1204', name: 'User Execution' },
      { id: 'T1047', name: 'Windows Management Instrumentation' },
    ]
  },
  {
    id: 'TA0003', name: 'Persistence', color: '#eab308',
    techniques: [
      { id: 'T1098', name: 'Account Manipulation' },
      { id: 'T1197', name: 'BITS Jobs' },
      { id: 'T1547', name: 'Boot/Logon Autostart Execution' },
      { id: 'T1037', name: 'Boot/Logon Init Scripts' },
      { id: 'T1176', name: 'Browser Extensions' },
      { id: 'T1554', name: 'Compromise Host Software Binary' },
      { id: 'T1136', name: 'Create Account' },
      { id: 'T1543', name: 'Create/Modify System Process' },
      { id: 'T1546', name: 'Event Triggered Execution' },
      { id: 'T1133', name: 'External Remote Services' },
      { id: 'T1574', name: 'Hijack Execution Flow' },
      { id: 'T1525', name: 'Implant Internal Image' },
      { id: 'T1556', name: 'Modify Authentication Process' },
      { id: 'T1137', name: 'Office Application Startup' },
      { id: 'T1542', name: 'Pre-OS Boot' },
      { id: 'T1053', name: 'Scheduled Task/Job' },
      { id: 'T1505', name: 'Server Software Component' },
      { id: 'T1078', name: 'Valid Accounts' },
    ]
  },
  {
    id: 'TA0004', name: 'Privilege Escalation', color: '#22c55e',
    techniques: [
      { id: 'T1548', name: 'Abuse Elevation Control Mechanism' },
      { id: 'T1134', name: 'Access Token Manipulation' },
      { id: 'T1547', name: 'Boot/Logon Autostart Execution' },
      { id: 'T1037', name: 'Boot/Logon Init Scripts' },
      { id: 'T1543', name: 'Create/Modify System Process' },
      { id: 'T1484', name: 'Domain Policy Modification' },
      { id: 'T1611', name: 'Escape to Host' },
      { id: 'T1546', name: 'Event Triggered Execution' },
      { id: 'T1068', name: 'Exploitation for Privilege Escalation' },
      { id: 'T1574', name: 'Hijack Execution Flow' },
      { id: 'T1055', name: 'Process Injection' },
      { id: 'T1053', name: 'Scheduled Task/Job' },
      { id: 'T1078', name: 'Valid Accounts' },
    ]
  },
  {
    id: 'TA0005', name: 'Defense Evasion', color: '#06b6d4',
    techniques: [
      { id: 'T1548', name: 'Abuse Elevation Control Mechanism' },
      { id: 'T1134', name: 'Access Token Manipulation' },
      { id: 'T1197', name: 'BITS Jobs' },
      { id: 'T1622', name: 'Debugger Evasion' },
      { id: 'T1140', name: 'Deobfuscate/Decode Files' },
      { id: 'T1006', name: 'Direct Volume Access' },
      { id: 'T1484', name: 'Domain Policy Modification' },
      { id: 'T1480', name: 'Execution Guardrails' },
      { id: 'T1211', name: 'Exploitation for Defense Evasion' },
      { id: 'T1222', name: 'File/Directory Permissions Modification' },
      { id: 'T1564', name: 'Hide Artifacts' },
      { id: 'T1574', name: 'Hijack Execution Flow' },
      { id: 'T1562', name: 'Impair Defenses' },
      { id: 'T1070', name: 'Indicator Removal' },
      { id: 'T1202', name: 'Indirect Command Execution' },
      { id: 'T1036', name: 'Masquerading' },
      { id: 'T1556', name: 'Modify Authentication Process' },
      { id: 'T1578', name: 'Modify Cloud Compute Infrastructure' },
      { id: 'T1112', name: 'Modify Registry' },
      { id: 'T1601', name: 'Modify System Image' },
      { id: 'T1599', name: 'Network Boundary Bridging' },
      { id: 'T1027', name: 'Obfuscated Files/Information' },
      { id: 'T1647', name: 'Plist File Modification' },
      { id: 'T1542', name: 'Pre-OS Boot' },
      { id: 'T1055', name: 'Process Injection' },
      { id: 'T1207', name: 'Rogue Domain Controller' },
      { id: 'T1014', name: 'Rootkit' },
      { id: 'T1553', name: 'Subvert Trust Controls' },
      { id: 'T1218', name: 'System Binary Proxy Execution' },
      { id: 'T1216', name: 'System Script Proxy Execution' },
      { id: 'T1221', name: 'Template Injection' },
      { id: 'T1205', name: 'Traffic Signaling' },
      { id: 'T1127', name: 'Trusted Developer Utilities Proxy Execution' },
      { id: 'T1535', name: 'Unused/Unsupported Cloud Regions' },
      { id: 'T1550', name: 'Use Alternate Authentication Material' },
      { id: 'T1078', name: 'Valid Accounts' },
      { id: 'T1497', name: 'Virtualization/Sandbox Evasion' },
      { id: 'T1600', name: 'Weaken Encryption' },
      { id: 'T1220', name: 'XSL Script Processing' },
    ]
  },
  {
    id: 'TA0006', name: 'Credential Access', color: '#f43f5e',
    techniques: [
      { id: 'T1557', name: 'Adversary-in-the-Middle' },
      { id: 'T1110', name: 'Brute Force' },
      { id: 'T1555', name: 'Credentials from Password Stores' },
      { id: 'T1212', name: 'Exploitation for Credential Access' },
      { id: 'T1187', name: 'Forced Authentication' },
      { id: 'T1606', name: 'Forge Web Credentials' },
      { id: 'T1056', name: 'Input Capture' },
      { id: 'T1556', name: 'Modify Authentication Process' },
      { id: 'T1111', name: 'Multi-Factor Authentication Interception' },
      { id: 'T1621', name: 'Multi-Factor Authentication Request Generation' },
      { id: 'T1040', name: 'Network Sniffing' },
      { id: 'T1003', name: 'OS Credential Dumping' },
      { id: 'T1528', name: 'Steal Application Access Token' },
      { id: 'T1558', name: 'Steal or Forge Kerberos Tickets' },
      { id: 'T1539', name: 'Steal Web Session Cookie' },
      { id: 'T1552', name: 'Unsecured Credentials' },
    ]
  },
  {
    id: 'TA0007', name: 'Discovery', color: '#84cc16',
    techniques: [
      { id: 'T1087', name: 'Account Discovery' },
      { id: 'T1010', name: 'Application Window Discovery' },
      { id: 'T1217', name: 'Browser Information Discovery' },
      { id: 'T1580', name: 'Cloud Infrastructure Discovery' },
      { id: 'T1538', name: 'Cloud Service Dashboard' },
      { id: 'T1526', name: 'Cloud Service Discovery' },
      { id: 'T1619', name: 'Cloud Storage Object Discovery' },
      { id: 'T1613', name: 'Container and Resource Discovery' },
      { id: 'T1622', name: 'Debugger Evasion' },
      { id: 'T1652', name: 'Device Driver Discovery' },
      { id: 'T1482', name: 'Domain Trust Discovery' },
      { id: 'T1083', name: 'File and Directory Discovery' },
      { id: 'T1615', name: 'Group Policy Discovery' },
      { id: 'T1046', name: 'Network Service Discovery' },
      { id: 'T1135', name: 'Network Share Discovery' },
      { id: 'T1040', name: 'Network Sniffing' },
      { id: 'T1201', name: 'Password Policy Discovery' },
      { id: 'T1120', name: 'Peripheral Device Discovery' },
      { id: 'T1069', name: 'Permission Groups Discovery' },
      { id: 'T1057', name: 'Process Discovery' },
      { id: 'T1012', name: 'Query Registry' },
      { id: 'T1018', name: 'Remote System Discovery' },
      { id: 'T1518', name: 'Software Discovery' },
      { id: 'T1082', name: 'System Information Discovery' },
      { id: 'T1614', name: 'System Location Discovery' },
      { id: 'T1016', name: 'System Network Configuration Discovery' },
      { id: 'T1049', name: 'System Network Connections Discovery' },
      { id: 'T1033', name: 'System Owner/User Discovery' },
      { id: 'T1007', name: 'System Service Discovery' },
      { id: 'T1124', name: 'System Time Discovery' },
      { id: 'T1497', name: 'Virtualization/Sandbox Evasion' },
    ]
  },
  {
    id: 'TA0008', name: 'Lateral Movement', color: '#f59e0b',
    techniques: [
      { id: 'T1210', name: 'Exploitation of Remote Services' },
      { id: 'T1534', name: 'Internal Spearphishing' },
      { id: 'T1570', name: 'Lateral Tool Transfer' },
      { id: 'T1563', name: 'Remote Service Session Hijacking' },
      { id: 'T1021', name: 'Remote Services' },
      { id: 'T1091', name: 'Replication Through Removable Media' },
      { id: 'T1072', name: 'Software Deployment Tools' },
      { id: 'T1550', name: 'Use Alternate Authentication Material' },
    ]
  },
  {
    id: 'TA0009', name: 'Collection', color: '#10b981',
    techniques: [
      { id: 'T1557', name: 'Adversary-in-the-Middle' },
      { id: 'T1560', name: 'Archive Collected Data' },
      { id: 'T1123', name: 'Audio Capture' },
      { id: 'T1119', name: 'Automated Collection' },
      { id: 'T1185', name: 'Browser Session Hijacking' },
      { id: 'T1115', name: 'Clipboard Data' },
      { id: 'T1530', name: 'Data from Cloud Storage' },
      { id: 'T1602', name: 'Data from Configuration Repository' },
      { id: 'T1213', name: 'Data from Information Repositories' },
      { id: 'T1005', name: 'Data from Local System' },
      { id: 'T1039', name: 'Data from Network Shared Drive' },
      { id: 'T1025', name: 'Data from Removable Media' },
      { id: 'T1074', name: 'Data Staged' },
      { id: 'T1114', name: 'Email Collection' },
      { id: 'T1056', name: 'Input Capture' },
      { id: 'T1185', name: 'Man in the Browser' },
      { id: 'T1113', name: 'Screen Capture' },
      { id: 'T1125', name: 'Video Capture' },
    ]
  },
  {
    id: 'TA0011', name: 'Command & Control', color: '#3b82f6',
    techniques: [
      { id: 'T1071', name: 'Application Layer Protocol' },
      { id: 'T1092', name: 'Communication Through Removable Media' },
      { id: 'T1132', name: 'Data Encoding' },
      { id: 'T1001', name: 'Data Obfuscation' },
      { id: 'T1568', name: 'Dynamic Resolution' },
      { id: 'T1573', name: 'Encrypted Channel' },
      { id: 'T1008', name: 'Fallback Channels' },
      { id: 'T1105', name: 'Ingress Tool Transfer' },
      { id: 'T1104', name: 'Multi-Stage Channels' },
      { id: 'T1095', name: 'Non-Application Layer Protocol' },
      { id: 'T1571', name: 'Non-Standard Port' },
      { id: 'T1572', name: 'Protocol Tunneling' },
      { id: 'T1090', name: 'Proxy' },
      { id: 'T1219', name: 'Remote Access Software' },
      { id: 'T1205', name: 'Traffic Signaling' },
      { id: 'T1102', name: 'Web Service' },
    ]
  },
  {
    id: 'TA0010', name: 'Exfiltration', color: '#a855f7',
    techniques: [
      { id: 'T1020', name: 'Automated Exfiltration' },
      { id: 'T1030', name: 'Data Transfer Size Limits' },
      { id: 'T1048', name: 'Exfiltration Over Alternative Protocol' },
      { id: 'T1041', name: 'Exfiltration Over C2 Channel' },
      { id: 'T1011', name: 'Exfiltration Over Other Network Medium' },
      { id: 'T1052', name: 'Exfiltration Over Physical Medium' },
      { id: 'T1567', name: 'Exfiltration Over Web Service' },
      { id: 'T1029', name: 'Scheduled Transfer' },
      { id: 'T1537', name: 'Transfer Data to Cloud Account' },
    ]
  },
  {
    id: 'TA0040', name: 'Impact', color: '#ef4444',
    techniques: [
      { id: 'T1531', name: 'Account Access Removal' },
      { id: 'T1485', name: 'Data Destruction' },
      { id: 'T1486', name: 'Data Encrypted for Impact' },
      { id: 'T1565', name: 'Data Manipulation' },
      { id: 'T1491', name: 'Defacement' },
      { id: 'T1561', name: 'Disk Wipe' },
      { id: 'T1499', name: 'Endpoint Denial of Service' },
      { id: 'T1657', name: 'Financial Theft' },
      { id: 'T1495', name: 'Firmware Corruption' },
      { id: 'T1490', name: 'Inhibit System Recovery' },
      { id: 'T1498', name: 'Network Denial of Service' },
      { id: 'T1496', name: 'Resource Hijacking' },
      { id: 'T1489', name: 'Service Stop' },
      { id: 'T1529', name: 'System Shutdown/Reboot' },
    ]
  },
]

export default function MitreAttack() {
  const [mappings, setMappings] = useLocalStorage('pa::mitre-mappings', {})
  const [findings] = useLocalStorage('pa::findings', [])
  const [view, setView] = useState('heatmap')
  const [expandedTactic, setExpandedTactic] = useState(null)
  const [selectedTechnique, setSelectedTechnique] = useState(null)
  const [linkFinding, setLinkFinding] = useState('')

  const techCount = useMemo(() => {
    const counts = {}
    Object.values(mappings).forEach(techIds => {
      techIds.forEach(id => {
        counts[id] = (counts[id] || 0) + 1
      })
    })
    return counts
  }, [mappings])

  const totalMapped = Object.keys(mappings).length
  const coveredTactics = new Set(
    TACTICS.filter(t => t.techniques.some(tech => techCount[tech.id] > 0)).map(t => t.id)
  ).size

  const handleLinkFinding = (techId) => {
    if (!linkFinding) return
    const current = mappings[linkFinding] || []
    if (!current.includes(techId)) {
      setMappings({ ...mappings, [linkFinding]: [...current, techId] })
    }
    setLinkFinding('')
  }

  const handleUnlink = (findingId, techId) => {
    const current = mappings[findingId] || []
    const updated = current.filter(id => id !== techId)
    if (updated.length === 0) {
      const { [findingId]: _, ...rest } = mappings
      setMappings(rest)
    } else {
      setMappings({ ...mappings, [findingId]: updated })
    }
  }

  const getIntensity = (count) => {
    if (!count) return 'bg-cyber-panel border-cyber-border text-slate-500'
    if (count === 1) return 'bg-cyber-accent/20 border-cyber-accent/40 text-cyber-accent'
    if (count === 2) return 'bg-cyber-accent/40 border-cyber-accent/60 text-cyber-accent'
    return 'bg-cyber-accent/70 border-cyber-accent text-cyber-bg font-semibold'
  }

  const linkedFindings = selectedTechnique
    ? findings.filter(f => (mappings[f.id] || []).includes(selectedTechnique.id))
    : []

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Shield size={18} className="text-cyber-accent" />
            <h2 className="text-sm font-semibold text-slate-200">MITRE ATT&CK Mapper</h2>
          </div>
          <div className="flex gap-1">
            {['heatmap', 'list'].map(v => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1 text-xs rounded-md transition-colors capitalize ${
                  view === v ? 'bg-cyber-accent text-cyber-bg' : 'text-slate-400 hover:bg-cyber-panel'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="bg-cyber-panel border border-cyber-border rounded-md p-3 text-center">
            <div className="text-xl font-bold text-cyber-accent">{Object.values(techCount).reduce((a, b) => a + b, 0)}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Total Mappings</div>
          </div>
          <div className="bg-cyber-panel border border-cyber-border rounded-md p-3 text-center">
            <div className="text-xl font-bold text-slate-200">{Object.keys(techCount).length}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Techniques Covered</div>
          </div>
          <div className="bg-cyber-panel border border-cyber-border rounded-md p-3 text-center">
            <div className="text-xl font-bold text-slate-200">{coveredTactics} / {TACTICS.length}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Tactics Covered</div>
          </div>
        </div>

        {view === 'heatmap' && (
          <div className="overflow-x-auto">
            <div className="flex gap-2 pb-2" style={{ minWidth: `${TACTICS.length * 140}px` }}>
              {TACTICS.map(tactic => {
                const covered = tactic.techniques.filter(t => techCount[t.id] > 0).length
                return (
                  <div key={tactic.id} className="flex-shrink-0 w-32">
                    <div
                      className="text-[10px] font-semibold text-center py-1.5 px-1 rounded-t-md mb-1 cursor-pointer"
                      style={{ backgroundColor: tactic.color + '33', color: tactic.color, border: `1px solid ${tactic.color}55` }}
                    >
                      <div>{tactic.name}</div>
                      <div className="text-[9px] opacity-70 mt-0.5">{covered}/{tactic.techniques.length}</div>
                    </div>
                    <div className="space-y-0.5">
                      {tactic.techniques.map(tech => (
                        <button
                          key={`${tactic.id}-${tech.id}`}
                          onClick={() => setSelectedTechnique(tech)}
                          className={`w-full text-left px-1.5 py-1 text-[10px] rounded border transition-colors truncate ${getIntensity(techCount[tech.id])}`}
                          title={`${tech.id}: ${tech.name} (${techCount[tech.id] || 0} findings)`}
                        >
                          {tech.id}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {view === 'list' && (
          <div className="space-y-2">
            {TACTICS.map(tactic => {
              const covered = tactic.techniques.filter(t => techCount[t.id] > 0)
              const isOpen = expandedTactic === tactic.id
              return (
                <div key={tactic.id} className="border border-cyber-border rounded-md overflow-hidden">
                  <button
                    onClick={() => setExpandedTactic(isOpen ? null : tactic.id)}
                    className="w-full flex items-center justify-between px-3 py-2 hover:bg-cyber-panel transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      <span className="text-xs font-medium" style={{ color: tactic.color }}>{tactic.name}</span>
                      <span className="text-[10px] text-slate-500">{tactic.id}</span>
                    </div>
                    <span className="text-[10px] text-slate-400">{covered.length}/{tactic.techniques.length} covered</span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-cyber-border divide-y divide-cyber-border/50">
                      {tactic.techniques.map(tech => (
                        <button
                          key={tech.id}
                          onClick={() => setSelectedTechnique(tech)}
                          className={`w-full flex items-center justify-between px-4 py-2 text-xs hover:bg-cyber-panel transition-colors ${
                            techCount[tech.id] ? 'text-slate-200' : 'text-slate-500'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span className="font-mono text-[10px] text-slate-500">{tech.id}</span>
                            {tech.name}
                          </span>
                          {techCount[tech.id] > 0 && (
                            <span className="text-[10px] bg-cyber-accent/20 text-cyber-accent px-1.5 py-0.5 rounded">
                              {techCount[tech.id]}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {selectedTechnique && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-cyber-accent">{selectedTechnique.id}</span>
                <h3 className="text-sm font-semibold text-slate-200">{selectedTechnique.name}</h3>
              </div>
            </div>
            <button onClick={() => setSelectedTechnique(null)} className="text-slate-500 hover:text-slate-300">
              <X size={14} />
            </button>
          </div>

          <div className="mb-4">
            <div className="text-xs text-slate-400 mb-2">Link a finding to this technique</div>
            <div className="flex gap-2">
              <select
                value={linkFinding}
                onChange={(e) => setLinkFinding(e.target.value)}
                className="flex-1 bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="">Select finding...</option>
                {findings.map(f => (
                  <option key={f.id} value={f.id}>{f.title}</option>
                ))}
              </select>
              <button
                onClick={() => handleLinkFinding(selectedTechnique.id)}
                disabled={!linkFinding}
                className="btn-primary px-3 py-1.5 text-xs flex items-center gap-1"
              >
                <Link2 size={12} />
                Link
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400 mb-2">
              Linked findings ({linkedFindings.length})
            </div>
            {linkedFindings.length === 0 ? (
              <div className="text-xs text-slate-500 italic">No findings linked yet</div>
            ) : (
              <div className="space-y-1.5">
                {linkedFindings.map(f => (
                  <div key={f.id} className="flex items-center justify-between bg-cyber-panel border border-cyber-border rounded-md px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Check size={12} className="text-cyber-accent" />
                      <span className="text-xs text-slate-200">{f.title}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                        f.severity === 'Critical' ? 'bg-red-500/20 text-red-400' :
                        f.severity === 'High' ? 'bg-orange-500/20 text-orange-400' :
                        f.severity === 'Medium' ? 'bg-yellow-500/20 text-yellow-400' :
                        'bg-blue-500/20 text-blue-400'
                      }`}>{f.severity}</span>
                    </div>
                    <button
                      onClick={() => handleUnlink(f.id, selectedTechnique.id)}
                      className="text-slate-500 hover:text-red-400 transition-colors"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card p-4">
        <div className="text-xs text-slate-400 flex gap-4 flex-wrap">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded border border-cyber-border bg-cyber-panel inline-block" />
            Not covered
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded border border-cyber-accent/40 bg-cyber-accent/20 inline-block" />
            1 finding
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded border border-cyber-accent/60 bg-cyber-accent/40 inline-block" />
            2 findings
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded border border-cyber-accent bg-cyber-accent/70 inline-block" />
            3+ findings
          </span>
        </div>
      </div>
    </div>
  )
}
