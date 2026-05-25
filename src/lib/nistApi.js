const CACHE_KEY = 'pa::cve::cache'
const CACHE_TTL_MS = 60 * 60 * 1000 // 1 hour

// ── Cache helpers ────────────────────────────────────────────────────────────

function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

function saveCache(cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    // localStorage full or unavailable — silently ignore
  }
}

// ── NVD response parser ──────────────────────────────────────────────────────

export function parseNVDResponse(nvdJson) {
  const vuln = nvdJson?.vulnerabilities?.[0]
  if (!vuln) return null
  const cve = vuln.cve

  // CVSS V3.1 → V3.0 → V2 fallback
  const metricsV31 = cve.metrics?.cvssMetricV31?.[0]
  const metricsV30 = cve.metrics?.cvssMetricV30?.[0]
  const metricsV2  = cve.metrics?.cvssMetricV2?.[0]

  const v3metrics = metricsV31 || metricsV30
  const cvssV3Score    = v3metrics?.cvssData?.baseScore    ?? null
  const cvssV3Severity = v3metrics?.cvssData?.baseSeverity ?? null
  const cvssV3Vector   = v3metrics?.cvssData?.vectorString ?? null

  const cvssV2Score    = metricsV2?.cvssData?.baseScore    ?? null
  const cvssV2Severity = metricsV2?.cvssData?.baseSeverity ?? null
  const cvssV2Vector   = metricsV2?.cvssData?.vectorString ?? null

  const cwes = cve.weaknesses
    ?.flatMap(w => w.description.map(d => d.value))
    .filter(Boolean)
    .filter(v => v !== 'NVD-CWE-Other' && v !== 'NVD-CWE-noinfo') || []

  const references = cve.references?.map(r => ({ url: r.url, tags: r.tags ?? [] })) || []

  return {
    id:            cve.id,
    description:   cve.descriptions?.find(d => d.lang === 'en')?.value || '',
    published:     cve.published    ?? null,
    lastModified:  cve.lastModified ?? null,
    status:        cve.vulnStatus   ?? null,
    cvssV3Score,
    cvssV3Severity,
    cvssV3Vector,
    cvssV2Score,
    cvssV2Severity,
    cvssV2Vector,
    cwes,
    references,
  }
}

// ── Core fetch with retry & timeout ─────────────────────────────────────────

async function fetchFromNVD(cveId, retryCount = 0) {
  const url = `https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(cveId)}`
  const signal = AbortSignal.timeout(8000)

  const res = await fetch(url, { signal })

  // Retry once on transient 5xx errors
  if (res.status >= 500 && retryCount === 0) {
    await new Promise(r => setTimeout(r, 1200))
    return fetchFromNVD(cveId, 1)
  }

  if (res.status === 404) return null
  if (!res.ok) throw new Error(`HTTP ${res.status}`)

  const json = await res.json()
  const totalResults = json?.totalResults ?? 0
  if (totalResults === 0 || !json?.vulnerabilities?.length) return null
  return json
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Fetch CVE details from NIST NVD with localStorage caching.
 * Returns a parsed CVE object, or { error: string } on failure.
 */
export async function fetchCVE(cveId) {
  if (!cveId || typeof cveId !== 'string') return { error: 'ID de CVE inválido' }

  const normalized = cveId.trim().toUpperCase()
  if (!/^CVE-\d{4}-\d{4,}$/.test(normalized)) {
    return { error: `Formato inválido: "${cveId}". Use CVE-YYYY-NNNNN` }
  }

  // Check cache
  const cache = loadCache()
  const cached = cache[normalized]
  if (cached) {
    const age = Date.now() - (cached.cachedAt ?? 0)
    if (age < CACHE_TTL_MS) {
      return cached.data
    }
  }

  try {
    const nvdJson = await fetchFromNVD(normalized)
    if (nvdJson === null) {
      const result = { error: 'CVE não encontrado no banco de dados NIST' }
      // Cache negative result for 15 min to avoid hammering the API
      cache[normalized] = { data: result, cachedAt: Date.now() - CACHE_TTL_MS + 15 * 60 * 1000 }
      saveCache(cache)
      return result
    }

    const parsed = parseNVDResponse(nvdJson)
    if (!parsed) return { error: 'Resposta inválida do NIST NVD' }

    cache[normalized] = { data: parsed, cachedAt: Date.now() }
    saveCache(cache)
    return parsed
  } catch (err) {
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError'
    return {
      error: isTimeout
        ? 'Tempo esgotado — NIST API não respondeu em 8s'
        : 'Erro de rede — NIST API indisponível'
    }
  }
}

/** Remove all cached CVE data */
export function clearCVECache() {
  localStorage.removeItem(CACHE_KEY)
}

/** Return all CVE IDs currently in cache */
export function getCachedCVEIds() {
  const cache = loadCache()
  return Object.keys(cache)
}
