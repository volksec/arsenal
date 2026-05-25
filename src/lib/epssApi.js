const EPSS_CACHE_KEY = 'pa::epss::cache'
const KEV_CACHE_KEY  = 'pa::kev::cache'

const EPSS_CACHE_TTL_MS = 6  * 60 * 60 * 1000  // 6 hours
const KEV_CACHE_TTL_MS  = 24 * 60 * 60 * 1000  // 24 hours

// ── Generic cache helpers ─────────────────────────────────────────────────────

function loadCache(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

function saveCache(key, cache) {
  try {
    localStorage.setItem(key, JSON.stringify(cache))
  } catch {
    // localStorage full or unavailable — silently ignore
  }
}

// ── EPSS ─────────────────────────────────────────────────────────────────────

/**
 * Fetch EPSS score for a CVE from FIRST.org.
 * Returns { epss: number, percentile: number } or null on any error.
 * Results are cached in localStorage for 6 hours.
 */
export async function fetchEPSS(cveId) {
  if (!cveId || typeof cveId !== 'string') return null

  const normalized = cveId.trim().toUpperCase()

  // Check cache
  const cache  = loadCache(EPSS_CACHE_KEY)
  const cached = cache[normalized]
  if (cached) {
    const age = Date.now() - (cached.cachedAt ?? 0)
    if (age < EPSS_CACHE_TTL_MS) {
      return cached.data
    }
  }

  try {
    const url    = `https://api.first.org/data/v1/epss?cve=${encodeURIComponent(normalized)}`
    const signal = AbortSignal.timeout(5000)
    const res    = await fetch(url, { signal })
    if (!res.ok) return null

    const json = await res.json()
    const entry = json?.data?.[0]
    if (!entry) return null

    const result = {
      epss:       parseFloat(entry.epss)       || 0,
      percentile: parseFloat(entry.percentile) || 0,
    }

    cache[normalized] = { data: result, cachedAt: Date.now() }
    saveCache(EPSS_CACHE_KEY, cache)
    return result
  } catch {
    return null
  }
}

/** Remove all cached EPSS data */
export function clearEPSSCache() {
  localStorage.removeItem(EPSS_CACHE_KEY)
}

// ── CISA KEV ──────────────────────────────────────────────────────────────────

const KEV_SINGLETON_KEY = '__kev__'

/**
 * Fetch the CISA Known Exploited Vulnerabilities catalog.
 * Returns the parsed JSON (shape: { vulnerabilities: [...] }) or null on error.
 * Result is cached in localStorage for 24 hours.
 * CORS failures are swallowed silently (returns null).
 */
export async function fetchCISAKEV() {
  // Check cache
  const cache  = loadCache(KEV_CACHE_KEY)
  const cached = cache[KEV_SINGLETON_KEY]
  if (cached) {
    const age = Date.now() - (cached.cachedAt ?? 0)
    if (age < KEV_CACHE_TTL_MS) {
      return cached.data
    }
  }

  try {
    const url    = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'
    const signal = AbortSignal.timeout(8000)
    const res    = await fetch(url, { signal })
    if (!res.ok) return null

    const json = await res.json()
    if (!json?.vulnerabilities) return null

    cache[KEV_SINGLETON_KEY] = { data: json, cachedAt: Date.now() }
    saveCache(KEV_CACHE_KEY, cache)
    return json
  } catch {
    // Includes CORS errors, network errors, timeouts — all silently return null
    return null
  }
}

/**
 * Returns true if the given cveId appears in the CISA KEV vulnerabilities list.
 * Case-insensitive comparison.
 */
export function isCISAKEV(kevData, cveId) {
  if (!kevData?.vulnerabilities || !cveId) return false
  const normalized = cveId.trim().toUpperCase()
  return kevData.vulnerabilities.some(
    v => (v.cveID ?? '').toUpperCase() === normalized
  )
}

/** Remove cached KEV data */
export function clearKEVCache() {
  localStorage.removeItem(KEV_CACHE_KEY)
}
