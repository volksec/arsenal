/**
 * parseImport.js — Parser for security scanner exports into PentestArsenal findings format.
 * Supports: Burp Suite XML, OWASP ZAP XML, Nessus CSV (.nessus plaintext CSV)
 */

import { uid } from './utils.js'

// ── Severity normalizer ───────────────────────────────────────────────────────

const SEV_MAP = {
  // Burp
  high:          'high',
  medium:        'medium',
  low:           'low',
  information:   'info',
  info:          'info',
  // ZAP riskcode
  '3': 'high',
  '2': 'medium',
  '1': 'low',
  '0': 'info',
  // Nessus
  critical:      'critical',
  '4':           'critical',
}

function normSev(raw = '') {
  return SEV_MAP[raw.toLowerCase().trim()] ?? 'medium'
}

function stripTags(html = '') {
  return html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&#13;/g, '\n').trim()
}

function getText(el, tag) {
  const node = el.querySelector(tag)
  return node ? stripTags(node.textContent) : ''
}

// ── Burp Suite XML ────────────────────────────────────────────────────────────

export function parseBurpXml(xmlString) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlString, 'text/xml')
  const issues = Array.from(doc.querySelectorAll('issue'))
  if (!issues.length) throw new Error('Nenhuma issue encontrada no XML do Burp Suite')

  return issues.map(issue => {
    const host     = getText(issue, 'host')
    const path     = getText(issue, 'path')
    const name     = getText(issue, 'name')
    const severity = normSev(getText(issue, 'severity'))
    const detail   = getText(issue, 'issueDetail') || getText(issue, 'detail')
    const bg       = getText(issue, 'issueBackground')
    const remBg    = getText(issue, 'remediationBackground')
    const remDet   = getText(issue, 'remediationDetail')
    const refs     = getText(issue, 'references')
    const location = getText(issue, 'location')

    // Extract request/response from first requestresponse block
    const reqEl  = issue.querySelector('requestresponse request')
    const resEl  = issue.querySelector('requestresponse response')
    let request  = ''
    let response = ''
    try {
      if (reqEl)  request  = atob(reqEl.textContent.trim()).replace(/\r\n/g, '\n')
    } catch { request = reqEl?.textContent.trim() ?? '' }
    try {
      if (resEl) response = atob(resEl.textContent.trim()).replace(/\r\n/g, '\n')
    } catch { response = resEl?.textContent.trim() ?? '' }

    const url = location || (host && path ? `${host}${path}` : host)

    return {
      id: uid('imp'),
      title: name || 'Imported Finding',
      scope: 'web',
      severity,
      status: 'open',
      url,
      affectedComponent: location || path || '',
      description: [bg, detail].filter(Boolean).join('\n\n'),
      remediation: [remBg, remDet].filter(Boolean).join('\n\n'),
      references: refs,
      reproSteps: '',
      impact: '',
      cvss: '',
      cves: [],
      cwes: [],
      vulnType: name || '',
      vulnTypeCustom: '',
      environment: 'prod',
      pocImages: [],
      notes: `Importado do Burp Suite\nHost: ${host}`,
      targetId: '',
      targetName: host || '',
      request,
      response,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _source: 'burp',
    }
  })
}

// ── OWASP ZAP XML ─────────────────────────────────────────────────────────────

export function parseZapXml(xmlString) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlString, 'text/xml')
  const alerts = Array.from(doc.querySelectorAll('alertitem'))
  if (!alerts.length) throw new Error('Nenhum alert encontrado no XML do OWASP ZAP')

  const siteEl  = doc.querySelector('site')
  const siteName = siteEl ? siteEl.getAttribute('name') || '' : ''

  return alerts.map(alert => {
    const name       = getText(alert, 'alert') || getText(alert, 'name')
    const riskCode   = getText(alert, 'riskcode')
    const severity   = normSev(riskCode)
    const desc       = getText(alert, 'desc')
    const solution   = getText(alert, 'solution')
    const refs       = getText(alert, 'reference')
    const cweId      = getText(alert, 'cweid')
    const otherInfo  = getText(alert, 'otherinfo')

    // Collect all instance URIs
    const instances = Array.from(alert.querySelectorAll('instance'))
    const uris   = instances.map(i => getText(i, 'uri')).filter(Boolean)
    const params = instances.map(i => getText(i, 'param')).filter(Boolean)
    const url    = uris[0] || siteName

    const cwes = cweId && cweId !== '0' ? [`CWE-${cweId}`] : []

    let reproSteps = ''
    if (instances.length > 0) {
      reproSteps = instances.slice(0, 5).map(i => {
        const uri    = getText(i, 'uri')
        const method = getText(i, 'method')
        const param  = getText(i, 'param')
        const attack = getText(i, 'attack')
        const ev     = getText(i, 'evidence')
        return [
          method && uri ? `${method} ${uri}` : uri,
          param         ? `Parâmetro: ${param}` : '',
          attack        ? `Payload: ${attack}` : '',
          ev            ? `Evidência: ${ev}` : '',
        ].filter(Boolean).join('\n')
      }).join('\n\n---\n\n')
    }

    return {
      id: uid('imp'),
      title: name || 'ZAP Alert',
      scope: 'web',
      severity,
      status: 'open',
      url,
      affectedComponent: params.join(', ') || '',
      description: [desc, otherInfo].filter(Boolean).join('\n\n'),
      remediation: solution || '',
      references: refs,
      reproSteps,
      impact: '',
      cvss: '',
      cves: [],
      cwes,
      vulnType: name || '',
      vulnTypeCustom: '',
      environment: 'prod',
      pocImages: [],
      notes: `Importado do OWASP ZAP\nSite: ${siteName}\nTotal instâncias: ${uris.length}`,
      targetId: '',
      targetName: siteName,
      request: '',
      response: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _source: 'zap',
    }
  })
}

// ── Nessus CSV ────────────────────────────────────────────────────────────────

function parseCsvLine(line) {
  const cols = []
  let cur = ''
  let inQuote = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      if (inQuote && line[i + 1] === '"') { cur += '"'; i++ }
      else { inQuote = !inQuote }
    } else if (c === ',' && !inQuote) {
      cols.push(cur); cur = ''
    } else {
      cur += c
    }
  }
  cols.push(cur)
  return cols
}

export function parseNessusCsv(csvString) {
  const lines = csvString.split(/\r?\n/).filter(Boolean)
  if (lines.length < 2) throw new Error('CSV vazio ou sem dados')

  const headers = parseCsvLine(lines[0]).map(h => h.trim().toLowerCase())

  const col = name => {
    const alts = {
      'plugin id': ['plugin id', 'plugin_id', 'pluginid'],
      'cve':       ['cve'],
      'risk':      ['risk'],
      'host':      ['host'],
      'protocol':  ['protocol'],
      'port':      ['port'],
      'name':      ['name'],
      'synopsis':  ['synopsis'],
      'description': ['description'],
      'solution':  ['solution'],
      'see also':  ['see also', 'see_also'],
      'plugin output': ['plugin output', 'plugin_output'],
      'cvss v3.0 base score': ['cvss v3.0 base score', 'cvss_v3_base_score', 'cvss3'],
      'cvss v2.0 base score': ['cvss v2.0 base score', 'cvss2'],
    }
    const candidates = alts[name] || [name]
    for (const c of candidates) {
      const idx = headers.indexOf(c)
      if (idx !== -1) return idx
    }
    return -1
  }

  const idxRisk  = col('risk')
  const idxHost  = col('host')
  const idxPort  = col('port')
  const idxProto = col('protocol')
  const idxName  = col('name')
  const idxSyn   = col('synopsis')
  const idxDesc  = col('description')
  const idxSol   = col('solution')
  const idxCve   = col('cve')
  const idxCvss3 = col('cvss v3.0 base score')
  const idxCvss2 = col('cvss v2.0 base score')
  const idxOut   = col('plugin output')
  const idxSeeAlso = col('see also')

  const rows = lines.slice(1).map(l => parseCsvLine(l))
  const findings = []

  for (const row of rows) {
    const risk = row[idxRisk]?.trim() || 'None'
    if (risk.toLowerCase() === 'none') continue  // skip informational no-risk items

    const host    = row[idxHost]?.trim() || ''
    const port    = row[idxPort]?.trim() || ''
    const proto   = row[idxProto]?.trim() || ''
    const name    = row[idxName]?.trim() || 'Nessus Finding'
    const syn     = row[idxSyn]?.trim() || ''
    const desc    = row[idxDesc]?.trim() || ''
    const sol     = row[idxSol]?.trim() || ''
    const cveRaw  = row[idxCve]?.trim() || ''
    const cvss3   = row[idxCvss3]?.trim() || ''
    const cvss2   = row[idxCvss2]?.trim() || ''
    const out     = row[idxOut]?.trim() || ''
    const seeAlso = row[idxSeeAlso]?.trim() || ''

    const cves = cveRaw
      ? cveRaw.split(/[\s,]+/).map(c => c.toUpperCase()).filter(c => /^CVE-\d{4}-\d+$/.test(c))
      : []

    const cvss = cvss3 && cvss3 !== '0.0' ? cvss3 : cvss2 || ''
    const url  = host ? `${proto ? proto + '://' : ''}${host}${port && port !== '0' ? ':' + port : ''}` : ''

    findings.push({
      id: uid('imp'),
      title: name,
      scope: 'infra',
      severity: normSev(risk),
      status: 'open',
      url,
      affectedComponent: `${host}${port && port !== '0' ? ':' + port : ''}`,
      description: [syn, desc].filter(Boolean).join('\n\n'),
      remediation: sol,
      references: seeAlso,
      reproSteps: out ? `Plugin Output:\n${out}` : '',
      impact: '',
      cvss,
      cves,
      cwes: [],
      vulnType: name,
      vulnTypeCustom: '',
      environment: 'prod',
      pocImages: [],
      notes: `Importado do Nessus\nHost: ${host} | Port: ${port}/${proto}`,
      targetId: '',
      targetName: host,
      request: '',
      response: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _source: 'nessus',
    })
  }

  if (!findings.length) throw new Error('Nenhum finding com risco detectado (Risk ≠ None)')
  return findings
}

// ── Auto-detect format ────────────────────────────────────────────────────────

export function detectAndParse(content, filename = '') {
  const lower = filename.toLowerCase()
  const trimmed = content.trimStart()

  // Force Nessus CSV by extension or header
  if (lower.endsWith('.csv') || (trimmed.startsWith('"') && trimmed.includes('Plugin ID') ) || trimmed.toLowerCase().startsWith('plugin id,')) {
    return { source: 'Nessus CSV', findings: parseNessusCsv(content) }
  }

  // XML — detect by root element
  if (trimmed.startsWith('<')) {
    if (/<issues[\s>]/.test(trimmed) || trimmed.includes('<issue>')) {
      return { source: 'Burp Suite XML', findings: parseBurpXml(content) }
    }
    if (/OWASPZAPReport/i.test(trimmed) || trimmed.includes('<alertitem>')) {
      return { source: 'OWASP ZAP XML', findings: parseZapXml(content) }
    }
  }

  throw new Error('Formato não reconhecido. Suportados: Burp Suite XML, OWASP ZAP XML, Nessus CSV.')
}
