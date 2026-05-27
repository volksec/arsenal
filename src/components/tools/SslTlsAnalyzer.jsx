import { useState } from 'react'
import { ShieldCheck, ShieldAlert, ShieldX, Loader2, Search, AlertTriangle } from 'lucide-react'
import { api } from '../../lib/api.js'

const GRADE_COLORS = {
  A: 'text-green-400 border-green-500/40 bg-green-500/10',
  B: 'text-cyan-400 border-cyan-500/40 bg-cyan-500/10',
  C: 'text-yellow-400 border-yellow-500/40 bg-yellow-500/10',
  D: 'text-orange-400 border-orange-500/40 bg-orange-500/10',
  F: 'text-red-400 border-red-500/40 bg-red-500/10',
}

const SEV_COLORS = {
  critical: 'text-red-400 bg-red-500/10 border-red-500/30',
  high:     'text-orange-400 bg-orange-500/10 border-orange-500/30',
  medium:   'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
  low:      'text-blue-400 bg-blue-500/10 border-blue-500/30',
  info:     'text-slate-400 bg-slate-500/10 border-slate-500/30',
}

function IssueRow({ issue }) {
  return (
    <div className={`flex items-start gap-2 text-xs rounded px-2.5 py-1.5 border ${SEV_COLORS[issue.severity] || SEV_COLORS.info}`}>
      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
      <span>{issue.msg}</span>
      <span className="ml-auto font-bold uppercase shrink-0">{issue.severity}</span>
    </div>
  )
}

function Row({ label, value, mono, color }) {
  if (value === undefined || value === null || value === '') return null
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 border-b border-cyber-border/30 last:border-0">
      <span className="text-xs text-slate-500 shrink-0">{label}</span>
      <span className={`text-xs text-right break-all ${mono ? 'font-mono' : ''} ${color || 'text-slate-300'}`}>{value}</span>
    </div>
  )
}

export default function SslTlsAnalyzer() {
  const [host, setHost] = useState('')
  const [port, setPort] = useState('443')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  async function analyze() {
    if (!host.trim()) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await api.sslAnalyze(host.trim(), parseInt(port, 10) || 443)
      setResult(data)
    } catch (err) {
      setError(err.message || 'Erro ao analisar SSL/TLS')
    } finally {
      setLoading(false)
    }
  }

  const cert = result?.certificate || {}
  const daysLeft = cert.days_until_expiry
  const daysColor = daysLeft == null ? '' : daysLeft < 0 ? 'text-red-400' : daysLeft < 30 ? 'text-yellow-400' : 'text-green-400'

  return (
    <div className="card p-5 space-y-4">
      {/* Input */}
      <div className="flex gap-2">
        <input
          className="input flex-1"
          value={host}
          onChange={e => setHost(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && analyze()}
          placeholder="example.com"
        />
        <input
          className="input w-20 text-center"
          value={port}
          onChange={e => setPort(e.target.value)}
          placeholder="443"
          type="number"
          min="1"
          max="65535"
        />
        <button onClick={analyze} disabled={loading || !host.trim()} className="btn-primary flex items-center gap-1.5 disabled:opacity-50">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Analisar
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-red-400 bg-red-500/10 border border-red-500/30 rounded px-3 py-2 text-sm">
          <ShieldX className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center gap-4">
            <div className={`text-4xl font-bold w-16 h-16 rounded-xl border-2 flex items-center justify-center ${GRADE_COLORS[result.grade] || GRADE_COLORS.F}`}>
              {result.grade}
            </div>
            <div>
              <div className="text-slate-100 font-semibold">{result.host}:{result.port}</div>
              <div className="text-sm text-slate-400">{result.tls_version || 'Versão TLS desconhecida'} · {result.cipher || '—'} ({result.cipher_bits || '?'} bits)</div>
              <div className="flex items-center gap-2 mt-1">
                <span className={`text-xs px-2 py-0.5 rounded-full border ${result.hsts ? 'text-green-400 border-green-500/30 bg-green-500/10' : 'text-yellow-400 border-yellow-500/30 bg-yellow-500/10'}`}>
                  HSTS {result.hsts ? '✓' : '✗'}
                </span>
                <span className="text-xs text-slate-500">Score: {result.score}/100</span>
              </div>
            </div>
          </div>

          {/* Issues */}
          {result.issues?.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Problemas detectados</div>
              {result.issues.map((iss, i) => <IssueRow key={i} issue={iss} />)}
            </div>
          )}

          {/* Cert info */}
          {cert.subject_cn && (
            <div className="card p-3 space-y-0.5">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Certificado</div>
              <Row label="CN"       value={cert.subject_cn} />
              <Row label="Emitido por" value={cert.issuer_cn} />
              <Row label="Organização" value={cert.issuer_org} />
              <Row label="Válido até" value={cert.not_after ? new Date(cert.not_after).toLocaleDateString('pt-BR') : ''} color={daysColor} />
              <Row label="Dias restantes" value={daysLeft != null ? String(daysLeft) : ''} color={daysColor} />
              {cert.san?.length > 0 && (
                <Row label="SANs" value={cert.san.slice(0, 5).join(', ') + (cert.san.length > 5 ? ` +${cert.san.length - 5}` : '')} mono />
              )}
            </div>
          )}

          {(!result.issues || result.issues.length === 0) && (
            <div className="flex items-center gap-2 text-green-400 bg-green-500/10 border border-green-500/30 rounded px-3 py-2 text-sm">
              <ShieldCheck className="w-4 h-4 shrink-0" /> Nenhum problema crítico detectado
            </div>
          )}
        </div>
      )}
    </div>
  )
}
