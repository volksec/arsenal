import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fetchCVE, parseNVDResponse, clearCVECache, getCachedCVEIds } from '../lib/nistApi.js'

// ── localStorage mock ──────────────────────────────────────────────────────

const _store = {}
const localStorageMock = {
  getItem:    (k) => _store[k] ?? null,
  setItem:    (k, v) => { _store[k] = String(v) },
  removeItem: (k) => { delete _store[k] },
  clear:      () => { Object.keys(_store).forEach(k => delete _store[k]) },
}
vi.stubGlobal('localStorage', localStorageMock)

// ── Sample NVD payload ─────────────────────────────────────────────────────

const SAMPLE_NVD = {
  totalResults: 1,
  vulnerabilities: [{
    cve: {
      id: 'CVE-2021-44228',
      published: '2021-12-10T00:00:00.000',
      lastModified: '2021-12-15T00:00:00.000',
      vulnStatus: 'Analyzed',
      descriptions: [
        { lang: 'en', value: 'Apache Log4j2 JNDI features do not protect against attacker controlled LDAP.' },
        { lang: 'es', value: 'Descripción en español.' },
      ],
      metrics: {
        cvssMetricV31: [{
          cvssData: {
            baseScore: 10.0,
            baseSeverity: 'CRITICAL',
            vectorString: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H',
          },
        }],
      },
      weaknesses: [
        { description: [{ value: 'CWE-502' }, { value: 'NVD-CWE-Other' }] },
      ],
      references: [
        { url: 'https://logging.apache.org/log4j/2.x/security.html', tags: ['Vendor Advisory'] },
        { url: 'https://nvd.nist.gov/vuln/detail/CVE-2021-44228', tags: [] },
      ],
    },
  }],
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('parseNVDResponse', () => {
  it('extracts CVE id and description', () => {
    const result = parseNVDResponse(SAMPLE_NVD)
    expect(result.id).toBe('CVE-2021-44228')
    expect(result.description).toContain('Log4j2')
  })

  it('extracts CVSS V3.1 score and severity', () => {
    const result = parseNVDResponse(SAMPLE_NVD)
    expect(result.cvssV3Score).toBe(10.0)
    expect(result.cvssV3Severity).toBe('CRITICAL')
    expect(result.cvssV3Vector).toContain('CVSS:3.1')
  })

  it('filters out NVD-CWE-Other from cwes array', () => {
    const result = parseNVDResponse(SAMPLE_NVD)
    expect(result.cwes).toContain('CWE-502')
    expect(result.cwes).not.toContain('NVD-CWE-Other')
  })

  it('includes references with url and tags', () => {
    const result = parseNVDResponse(SAMPLE_NVD)
    expect(result.references.length).toBe(2)
    expect(result.references[0].url).toMatch(/apache/)
    expect(result.references[0].tags).toContain('Vendor Advisory')
  })

  it('returns null for empty or malformed input', () => {
    expect(parseNVDResponse(null)).toBeNull()
    expect(parseNVDResponse({})).toBeNull()
    expect(parseNVDResponse({ vulnerabilities: [] })).toBeNull()
  })

  it('falls back to V3.0 when V3.1 missing', () => {
    const nvd = JSON.parse(JSON.stringify(SAMPLE_NVD))
    delete nvd.vulnerabilities[0].cve.metrics.cvssMetricV31
    nvd.vulnerabilities[0].cve.metrics.cvssMetricV30 = [{
      cvssData: { baseScore: 9.0, baseSeverity: 'CRITICAL', vectorString: 'CVSS:3.0/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H' },
    }]
    const result = parseNVDResponse(nvd)
    expect(result.cvssV3Score).toBe(9.0)
  })
})

describe('fetchCVE — validation', () => {
  beforeEach(() => localStorageMock.clear())

  it('rejects null/undefined input', async () => {
    const r = await fetchCVE(null)
    expect(r).toHaveProperty('error')
  })

  it('rejects invalid format', async () => {
    const r = await fetchCVE('CVE-2021')
    expect(r.error).toContain('Formato inválido')
  })

  it('rejects non-string input', async () => {
    const r = await fetchCVE(12345)
    expect(r).toHaveProperty('error')
  })

  it('accepts lowercase CVE ID', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => SAMPLE_NVD,
    })
    const r = await fetchCVE('cve-2021-44228')
    expect(r).not.toHaveProperty('error')
    expect(r.id).toBe('CVE-2021-44228')
  })
})

describe('fetchCVE — caching', () => {
  beforeEach(() => {
    localStorageMock.clear()
    vi.restoreAllMocks()
  })

  it('returns cached result without fetching again', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => SAMPLE_NVD })
    global.fetch = fetchMock

    await fetchCVE('CVE-2021-44228')
    const second = await fetchCVE('CVE-2021-44228')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(second.id).toBe('CVE-2021-44228')
  })

  it('stores result in cache after successful fetch', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true, status: 200, json: async () => SAMPLE_NVD,
    })
    await fetchCVE('CVE-2021-44228')
    expect(getCachedCVEIds()).toContain('CVE-2021-44228')
  })

  it('clears cache with clearCVECache()', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true, status: 200, json: async () => SAMPLE_NVD,
    })
    await fetchCVE('CVE-2021-44228')
    clearCVECache()
    expect(getCachedCVEIds()).toHaveLength(0)
  })
})

describe('fetchCVE — network errors', () => {
  beforeEach(() => localStorageMock.clear())

  it('returns timeout error on AbortError', async () => {
    const err = new Error('signal timed out')
    err.name = 'TimeoutError'
    global.fetch = vi.fn().mockRejectedValueOnce(err)
    const r = await fetchCVE('CVE-2021-44228')
    expect(r.error).toContain('Tempo esgotado')
  })

  it('returns network error on generic fetch failure', async () => {
    global.fetch = vi.fn().mockRejectedValueOnce(new Error('network failure'))
    const r = await fetchCVE('CVE-2021-99999')
    expect(r.error).toContain('Erro de rede')
  })

  it('returns not-found error when NVD returns 0 results', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ totalResults: 0, vulnerabilities: [] }),
    })
    const r = await fetchCVE('CVE-2021-99999')
    expect(r.error).toContain('não encontrado')
  })

  it('retries once on 500 and succeeds', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => SAMPLE_NVD })
    global.fetch = fetchMock
    // Override the retry delay to avoid slow test
    vi.useFakeTimers()
    const promise = fetchCVE('CVE-2021-44228')
    await vi.runAllTimersAsync()
    const r = await promise
    vi.useRealTimers()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(r.id).toBe('CVE-2021-44228')
  })
})
