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

// ── OpenVAS / GVM XML ─────────────────────────────────────────────────────────

const OPENVAS_SEV_MAP = { High: 'high', Medium: 'medium', Low: 'low', Log: 'info', Alarm: 'info' }

export function parseOpenVasXml(xmlString) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlString, 'text/xml')
  const results = Array.from(doc.querySelectorAll('result'))
  if (!results.length) throw new Error('Nenhum resultado encontrado no XML do OpenVAS/GVM')

  return results.map(r => {
    const name     = getText(r, 'name')
    const host     = getText(r, 'host') || getText(r, 'ip')
    const port     = getText(r, 'port')
    const threat   = getText(r, 'threat')
    const severity = OPENVAS_SEV_MAP[threat] || normSev(getText(r, 'severity'))
    const desc     = getText(r, 'description')
    const solution = getText(r, 'solution')

    // NVT info
    const nvtEl  = r.querySelector('nvt')
    const cveRaw = nvtEl ? getText(nvtEl, 'cve') : ''
    const cves   = cveRaw ? cveRaw.split(/[\s,]+/).filter(c => /^CVE-\d{4}-\d+$/i.test(c)).map(c => c.toUpperCase()) : []
    const cvss   = nvtEl ? getText(nvtEl, 'cvss_base') : ''
    const refs   = nvtEl ? getText(nvtEl, 'xref') : ''
    const oid    = nvtEl ? (nvtEl.getAttribute('oid') || '') : ''

    const url = host ? `${host}${port && port !== 'general/tcp' ? ':' + port.replace('/tcp','').replace('/udp','') : ''}` : ''

    return {
      id: uid('imp'),
      title: name || 'OpenVAS Finding',
      scope: 'infra',
      severity,
      status: 'open',
      url,
      affectedComponent: `${host}${port ? ':' + port : ''}`,
      description: desc,
      remediation: solution,
      references: refs,
      reproSteps: '',
      impact: '',
      cvss,
      cves,
      cwes: [],
      vulnType: name || '',
      vulnTypeCustom: '',
      environment: 'prod',
      pocImages: [],
      notes: `Importado do OpenVAS/GVM\nHost: ${host} | OID: ${oid}`,
      targetId: '',
      targetName: host,
      request: '',
      response: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _source: 'openvas',
    }
  })
}

// ── Semgrep JSON ──────────────────────────────────────────────────────────────

const SEMGREP_SEV_MAP = { ERROR: 'high', WARNING: 'medium', INFO: 'low', NOTE: 'info' }

export function parseSemgrepJson(jsonString) {
  let data
  try { data = JSON.parse(jsonString) } catch { throw new Error('JSON inválido para Semgrep') }
  const results = data.results || data
  if (!Array.isArray(results) || !results.length) throw new Error('Nenhum resultado Semgrep encontrado')

  return results.map(r => {
    const extra    = r.extra || {}
    const meta     = extra.metadata || {}
    const checkId  = r.check_id || ''
    const title    = meta.message || checkId.split('.').pop() || 'Semgrep Finding'
    const rawSev   = (extra.severity || meta.severity || 'WARNING').toUpperCase()
    const severity = SEMGREP_SEV_MAP[rawSev] || 'medium'
    const message  = extra.message || ''
    const path     = r.path || ''
    const line     = r.start?.line || ''
    const cweRaw   = [].concat(meta.cwe || [])
    const cwes     = cweRaw.map(c => String(c).match(/CWE-\d+/i)?.[0] || '').filter(Boolean)
    const cvss     = meta.cvss ? String(meta.cvss) : ''
    const fix      = extra.fix || meta.fix || ''

    return {
      id: uid('imp'),
      title,
      scope: 'web',
      severity,
      status: 'open',
      url: path + (line ? `:${line}` : ''),
      affectedComponent: path,
      description: message,
      remediation: fix,
      references: [].concat(meta.references || []).join('\n'),
      reproSteps: `Arquivo: ${path}\nLinha: ${line}\nRegra: ${checkId}`,
      impact: meta.impact || '',
      cvss,
      cves: [],
      cwes,
      vulnType: checkId.split('.').slice(-2).join(' / ') || title,
      vulnTypeCustom: '',
      environment: 'dev',
      pocImages: [],
      notes: `Importado do Semgrep\nRegra: ${checkId}`,
      targetId: '',
      targetName: path.split('/')[0] || '',
      request: '',
      response: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _source: 'semgrep',
    }
  })
}

// ── Trivy JSON ────────────────────────────────────────────────────────────────

const TRIVY_SEV_MAP = { CRITICAL: 'critical', HIGH: 'high', MEDIUM: 'medium', LOW: 'low', UNKNOWN: 'info' }

export function parseTrivyJson(jsonString) {
  let data
  try { data = JSON.parse(jsonString) } catch { throw new Error('JSON inválido para Trivy') }

  // Trivy schema: { Results: [{ Target, Vulnerabilities: [...] }] }
  const results = data.Results || data.results || []
  if (!Array.isArray(results)) throw new Error('Formato Trivy inválido')

  const findings = []
  for (const result of results) {
    const targetName = result.Target || ''
    for (const vuln of (result.Vulnerabilities || [])) {
      const sev = TRIVY_SEV_MAP[(vuln.Severity || '').toUpperCase()] || 'medium'
      const cves = vuln.VulnerabilityID && /^CVE-/i.test(vuln.VulnerabilityID)
        ? [vuln.VulnerabilityID.toUpperCase()] : []
      const cvss = vuln.CVSS
        ? String(Object.values(vuln.CVSS)[0]?.V3Score || Object.values(vuln.CVSS)[0]?.V2Score || '')
        : ''

      findings.push({
        id: uid('imp'),
        title: vuln.Title || vuln.VulnerabilityID || 'Trivy Finding',
        scope: 'infra',
        severity: sev,
        status: 'open',
        url: targetName,
        affectedComponent: `${vuln.PkgName || ''}@${vuln.InstalledVersion || ''}`,
        description: vuln.Description || '',
        remediation: vuln.FixedVersion ? `Atualizar para versão ${vuln.FixedVersion}` : '',
        references: (vuln.References || []).slice(0, 3).join('\n'),
        reproSteps: `Package: ${vuln.PkgName} ${vuln.InstalledVersion}\nFixed: ${vuln.FixedVersion || 'N/A'}`,
        impact: '',
        cvss,
        cves,
        cwes: [],
        vulnType: 'CVE Exploitation',
        vulnTypeCustom: '',
        environment: 'prod',
        pocImages: [],
        notes: `Importado do Trivy\nAlvo: ${targetName}`,
        targetId: '',
        targetName,
        request: '',
        response: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        _source: 'trivy',
      })
    }
  }

  if (!findings.length) throw new Error('Nenhuma vulnerabilidade Trivy encontrada')
  return findings
}

// ── Grype JSON ────────────────────────────────────────────────────────────────

export function parseGrypeJson(jsonString) {
  let data
  try { data = JSON.parse(jsonString) } catch { throw new Error('JSON inválido para Grype') }
  const matches = data.matches || []
  if (!matches.length) throw new Error('Nenhum match Grype encontrado')

  return matches.map(m => {
    const vuln    = m.vulnerability || {}
    const art     = m.artifact || {}
    const sev     = TRIVY_SEV_MAP[(vuln.severity || '').toUpperCase()] || 'medium'
    const cves    = vuln.id && /^CVE-/i.test(vuln.id) ? [vuln.id.toUpperCase()] : []
    const cvss    = vuln.cvss ? String(vuln.cvss[0]?.metrics?.baseScore || '') : ''

    return {
      id: uid('imp'),
      title: vuln.id || 'Grype Finding',
      scope: 'infra',
      severity: sev,
      status: 'open',
      url: art.locations?.[0]?.path || '',
      affectedComponent: `${art.name || ''}@${art.version || ''}`,
      description: vuln.description || '',
      remediation: vuln.fix?.versions?.length ? `Fix: ${vuln.fix.versions.join(', ')}` : '',
      references: (vuln.urls || []).slice(0, 3).join('\n'),
      reproSteps: `Package: ${art.name} ${art.version}\nType: ${art.type || ''}`,
      impact: '',
      cvss,
      cves,
      cwes: [],
      vulnType: 'CVE Exploitation',
      vulnTypeCustom: '',
      environment: 'prod',
      pocImages: [],
      notes: `Importado do Grype\nPackage: ${art.name}@${art.version}`,
      targetId: '',
      targetName: art.name || '',
      request: '',
      response: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _source: 'grype',
    }
  })
}

// ── Auto-detect format ────────────────────────────────────────────────────────

export function detectAndParse(content, filename = '') {
  const lower = filename.toLowerCase()
  const trimmed = content.trimStart()

  // Force Nessus CSV by extension or header
  if (lower.endsWith('.csv') || (trimmed.startsWith('"') && trimmed.includes('Plugin ID') ) || trimmed.toLowerCase().startsWith('plugin id,')) {
    return { source: 'Nessus CSV', findings: parseNessusCsv(content) }
  }

  // JSON — detect by structure
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(content)
      // Trivy
      if (parsed.Results || parsed.results) {
        const r = parsed.Results || parsed.results
        if (Array.isArray(r) && r[0]?.Vulnerabilities !== undefined) {
          return { source: 'Trivy JSON', findings: parseTrivyJson(content) }
        }
      }
      // Grype
      if (parsed.matches && Array.isArray(parsed.matches) && parsed.matches[0]?.vulnerability) {
        return { source: 'Grype JSON', findings: parseGrypeJson(content) }
      }
      // Semgrep
      if (parsed.results && Array.isArray(parsed.results) && parsed.results[0]?.check_id !== undefined) {
        return { source: 'Semgrep JSON', findings: parseSemgrepJson(content) }
      }
      if (Array.isArray(parsed) && parsed[0]?.check_id !== undefined) {
        return { source: 'Semgrep JSON', findings: parseSemgrepJson(content) }
      }
    } catch (_) {}
  }

  // XML — detect by root element
  if (trimmed.startsWith('<')) {
    if (/<issues[\s>]/.test(trimmed) || trimmed.includes('<issue>')) {
      return { source: 'Burp Suite XML', findings: parseBurpXml(content) }
    }
    if (/OWASPZAPReport/i.test(trimmed) || trimmed.includes('<alertitem>')) {
      return { source: 'OWASP ZAP XML', findings: parseZapXml(content) }
    }
    if (/report.*openvas|gvm|omp/i.test(trimmed) || trimmed.includes('<nvt ') || trimmed.includes('<result>')) {
      return { source: 'OpenVAS XML', findings: parseOpenVasXml(content) }
    }
  }

  throw new Error('Formato não reconhecido. Suportados: Burp Suite XML, OWASP ZAP XML, Nessus CSV, OpenVAS XML, Trivy JSON, Grype JSON, Semgrep JSON.')
}
