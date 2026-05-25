import { useState } from 'react'
import {
  Users, X, Copy, Check, Download, Eye, EyeOff,
  AlertTriangle, ChevronDown, RefreshCw, FileJson
} from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { generatePersonas, SUPPORTED_COUNTRIES } from '../lib/personaGen.js'
import { copyToClipboard, downloadFile } from '../lib/utils.js'

// ─── Skeleton card ─────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div className="card p-4 animate-pulse">
      <div className="flex items-center gap-3 mb-3">
        <div className="w-10 h-10 rounded-full bg-cyber-border shrink-0" />
        <div className="flex-1 space-y-1.5">
          <div className="h-3.5 bg-cyber-border rounded w-2/3" />
          <div className="h-2.5 bg-cyber-border rounded w-1/2" />
        </div>
      </div>
      <div className="space-y-2">
        <div className="h-2.5 bg-cyber-border rounded w-full" />
        <div className="h-2.5 bg-cyber-border rounded w-3/4" />
        <div className="h-2.5 bg-cyber-border rounded w-1/2" />
      </div>
      <div className="mt-3 pt-3 border-t border-cyber-border flex justify-between">
        <div className="h-6 bg-cyber-border rounded w-24" />
        <div className="h-6 bg-cyber-border rounded w-7" />
      </div>
    </div>
  )
}

// ─── Copy hook ─────────────────────────────────────────────────

function useCopy() {
  const [copied, setCopied] = useState('')
  function copy(key, text) {
    copyToClipboard(text)
    setCopied(key)
    setTimeout(() => setCopied(c => c === key ? '' : c), 1800)
  }
  return { copied, copy }
}

// ─── Field row with copy button ────────────────────────────────

function FieldRow({ label, value, copyKey, copied, onCopy, mono = false, secret = false }) {
  const [show, setShow] = useState(false)
  if (!value && value !== 0) return null
  const display = secret && !show ? '••••••••••••••' : String(value)
  return (
    <div className="flex items-start gap-2 py-1.5 border-b border-cyber-border/50 last:border-0">
      <span className="text-xs text-slate-500 w-32 shrink-0 mt-0.5">{label}</span>
      <span className={`flex-1 text-xs text-slate-200 break-all ${mono ? 'font-mono' : ''}`}>{display}</span>
      <div className="flex items-center gap-1 shrink-0">
        {secret && (
          <button
            onClick={() => setShow(s => !s)}
            className="btn-ghost p-1 text-slate-500 hover:text-slate-300"
            title={show ? 'Ocultar' : 'Mostrar'}
          >
            {show ? <EyeOff size={12} /> : <Eye size={12} />}
          </button>
        )}
        <button
          onClick={() => onCopy(copyKey, String(value))}
          className="btn-ghost p-1 text-slate-500 hover:text-cyber-accent"
          title="Copiar"
        >
          {copied === copyKey ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
        </button>
      </div>
    </div>
  )
}

// ─── Section heading ───────────────────────────────────────────

function Section({ title, children }) {
  return (
    <div className="mb-4">
      <div className="section-title mb-2">{title}</div>
      <div className="card p-0 overflow-hidden">
        <div className="divide-y divide-cyber-border/30 px-3">
          {children}
        </div>
      </div>
    </div>
  )
}

// ─── Detail modal ──────────────────────────────────────────────

function DetailModal({ persona, onClose }) {
  const { copied, copy } = useCopy()

  function copyJSON() {
    copy('json_all', JSON.stringify(persona, null, 2))
  }

  // Country flag
  const countryInfo = SUPPORTED_COUNTRIES.find(c => c.code === persona.country)
  const flag = countryInfo?.flag || ''

  const isBR = persona.country === 'BR'

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 fade-in"
      onClick={onClose}
    >
      <div
        className="bg-cyber-card border border-cyber-border rounded-lg w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-cyber-border shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold ${persona.sex === 'M' ? 'bg-cyber-accent/20 text-cyber-accent border border-cyber-accent/30' : 'bg-purple-500/20 text-purple-400 border border-purple-500/30'}`}>
              {persona.firstName.charAt(0)}{persona.lastName.charAt(0)}
            </div>
            <div>
              <div className="font-semibold text-slate-100 text-sm">{persona.fullName}</div>
              <div className="text-xs text-slate-400">{flag} {persona.countryName} · @{persona.username}</div>
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5"><X size={16} /></button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <Section title="Identidade">
            <FieldRow label="Nome completo"  value={persona.fullName}    copyKey="fullName"    copied={copied} onCopy={copy} />
            <FieldRow label="Username"        value={persona.username}    copyKey="username"    copied={copied} onCopy={copy} mono />
            <FieldRow label="Nickname"        value={persona.nickname}    copyKey="nickname"    copied={copied} onCopy={copy} mono />
            <FieldRow label="Sexo"            value={persona.sex === 'M' ? 'Masculino' : 'Feminino'} copyKey="sex" copied={copied} onCopy={copy} />
            <FieldRow label="Nascimento"      value={persona.birthDate}   copyKey="birthDate"   copied={copied} onCopy={copy} mono />
            <FieldRow label="Idade"           value={`${persona.age} anos`} copyKey="age"       copied={copied} onCopy={copy} />
            <FieldRow label="Signo"           value={persona.zodiac}      copyKey="zodiac"      copied={copied} onCopy={copy} />
            <FieldRow label="Nacionalidade"   value={persona.nationality} copyKey="nationality" copied={copied} onCopy={copy} />
          </Section>

          <Section title="Localização">
            <FieldRow label="País"            value={persona.countryName} copyKey="country"     copied={copied} onCopy={copy} />
            {persona.state  && <FieldRow label="Estado"  value={persona.stateAbbr ? `${persona.state} (${persona.stateAbbr})` : persona.state} copyKey="state" copied={copied} onCopy={copy} />}
            <FieldRow label="Cidade"          value={persona.city}        copyKey="city"        copied={copied} onCopy={copy} />
            {persona.zipCode && <FieldRow label="CEP / ZIP" value={persona.zipCode} copyKey="zipCode" copied={copied} onCopy={copy} mono />}
            {persona.address && <FieldRow label="Endereço" value={persona.address} copyKey="address" copied={copied} onCopy={copy} />}
          </Section>

          <Section title="Documentos">
            {isBR ? (
              <>
                <FieldRow label="CPF"         value={persona.cpf}         copyKey="cpf"         copied={copied} onCopy={copy} mono />
                <FieldRow label="RG"          value={persona.rg}          copyKey="rg"          copied={copied} onCopy={copy} mono />
              </>
            ) : (
              <FieldRow label={persona.idType || 'ID'} value={persona.idNumber} copyKey="idNumber" copied={copied} onCopy={copy} mono />
            )}
          </Section>

          <Section title="Contato">
            <FieldRow label="E-mail"          value={persona.email}       copyKey="email"       copied={copied} onCopy={copy} mono />
            <FieldRow label="E-mail 2"        value={persona.email2}      copyKey="email2"      copied={copied} onCopy={copy} mono />
            <FieldRow label="Telefone"        value={persona.phone}       copyKey="phone"       copied={copied} onCopy={copy} mono />
            <FieldRow label="Celular"         value={persona.mobile}      copyKey="mobile"      copied={copied} onCopy={copy} mono />
          </Section>

          <Section title="Físico">
            <FieldRow label="Altura"          value={persona.height}      copyKey="height"      copied={copied} onCopy={copy} />
            <FieldRow label="Peso"            value={persona.weight}      copyKey="weight"      copied={copied} onCopy={copy} />
            <FieldRow label="Tipo sanguíneo"  value={persona.bloodType}   copyKey="bloodType"   copied={copied} onCopy={copy} />
          </Section>

          <Section title="Perfil">
            <FieldRow label="Religião"        value={persona.religion}     copyKey="religion"   copied={copied} onCopy={copy} />
            <FieldRow label="Cor favorita"    value={persona.favoriteColor} copyKey="color"     copied={copied} onCopy={copy} />
          </Section>

          <Section title="Família">
            <FieldRow label="Nome do pai"     value={persona.fatherName}  copyKey="fatherName"  copied={copied} onCopy={copy} />
            <FieldRow label="Nome da mãe"     value={persona.motherName}  copyKey="motherName"  copied={copied} onCopy={copy} />
          </Section>

          <Section title="Segurança">
            <FieldRow label="Senha"           value={persona.password}    copyKey="password"    copied={copied} onCopy={copy} mono secret />
          </Section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-cyber-border flex items-center justify-between shrink-0">
          <span className="text-[10px] text-slate-600">
            Gerado em {new Date(persona.generatedAt).toLocaleString('pt-BR')}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={copyJSON}
              className="btn-secondary text-xs gap-1.5"
            >
              {copied === 'json_all' ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
              Copiar JSON
            </button>
            <button onClick={onClose} className="btn-ghost text-xs">
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Persona card ──────────────────────────────────────────────

function PersonaCard({ persona, onSelect, copied, onCopy }) {
  const countryInfo = SUPPORTED_COUNTRIES.find(c => c.code === persona.country)
  const flag = countryInfo?.flag || ''
  const isBR = persona.country === 'BR'
  const isMale = persona.sex === 'M'

  const initials = `${persona.firstName.charAt(0)}${persona.lastName.charAt(0)}`

  const location = [persona.city, persona.stateAbbr || persona.countryName].filter(Boolean).join(', ')

  return (
    <div className="card p-4 hover:border-cyber-accent/40 transition-colors group">
      {/* Avatar + name */}
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${isMale ? 'bg-cyber-accent/15 text-cyber-accent border border-cyber-accent/25' : 'bg-purple-500/15 text-purple-400 border border-purple-500/25'}`}>
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-slate-100 text-sm truncate">{persona.fullName}</div>
          <div className="text-xs text-slate-500 font-mono truncate">@{persona.username}</div>
        </div>
      </div>

      {/* Info rows */}
      <div className="space-y-1.5 text-xs mb-3">
        <div className="flex items-center gap-1.5 text-slate-400">
          <span className="text-base leading-none">{flag}</span>
          <span className="truncate">{location}</span>
        </div>
        {isBR ? (
          <div className="font-mono text-slate-400">
            CPF: <span className="text-slate-300">{persona.cpf}</span>
          </div>
        ) : (
          <div className="font-mono text-slate-400 truncate">
            {persona.idType}: <span className="text-slate-300">{persona.idNumber}</span>
          </div>
        )}
        <div className="text-slate-400 truncate">
          <span className="truncate">{persona.email}</span>
        </div>
      </div>

      {/* Footer actions */}
      <div className="flex items-center gap-1.5 pt-2.5 border-t border-cyber-border">
        <button
          onClick={() => onSelect(persona)}
          className="btn-ghost text-xs flex-1 justify-center border border-transparent hover:border-cyber-accent/30 hover:text-cyber-accent"
        >
          Ver detalhes
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onCopy(`card_${persona.id}`, JSON.stringify(persona, null, 2)) }}
          className="btn-ghost p-1.5 shrink-0"
          title="Copiar JSON"
        >
          {copied === `card_${persona.id}`
            ? <Check size={13} className="text-green-400" />
            : <Copy size={13} className="text-slate-500 group-hover:text-slate-300" />
          }
        </button>
      </div>
    </div>
  )
}

// ─── Main component ────────────────────────────────────────────

export default function Personas() {
  const [country, setCountry]   = useState('BR')
  const [sex, setSex]           = useState('random')
  const [minAge, setMinAge]     = useState(18)
  const [maxAge, setMaxAge]     = useState(45)
  const [qty, setQty]           = useState(5)
  const [personas, setPersonas] = useState([])
  const [loading, setLoading]   = useState(false)
  const [selected, setSelected] = useState(null)
  const { copied, copy }        = useCopy()

  async function generate() {
    setLoading(true)
    setSelected(null)
    await new Promise(r => setTimeout(r, 400))
    const result = generatePersonas({ country, sex, minAge, maxAge, qty })
    setPersonas(result)
    setLoading(false)
  }

  function exportJSON() {
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    downloadFile(
      `personas-${ts}.json`,
      JSON.stringify(personas, null, 2),
      'application/json;charset=utf-8'
    )
  }

  function copyAll() {
    copy('all', JSON.stringify(personas, null, 2))
  }

  const selectedCountry = SUPPORTED_COUNTRIES.find(c => c.code === country)

  return (
    <>
      <PageHeader
        icon={Users}
        title="Personas Fictícias"
        subtitle="Identidades geradas artificialmente para testes de segurança — uso exclusivo em ambientes autorizados"
      />

      {/* Ethical use warning */}
      <div className="rounded-md border border-yellow-700/40 bg-yellow-900/10 p-3 mb-5 flex items-start gap-2 text-xs text-yellow-200">
        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-yellow-400" />
        <div>
          <strong>Dados 100% fictícios —</strong> gerados algoritmicamente para uso em ambientes de teste autorizados
          (bug bounty, pentest contratado, QA). Nenhuma pessoa real é representada. Não utilize fora de contexto ético.
        </div>
      </div>

      {/* Generation form */}
      <div className="card p-5 mb-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">

          {/* Country */}
          <div>
            <label className="label">País</label>
            <div className="relative">
              <select
                className="input pr-8 appearance-none"
                value={country}
                onChange={e => setCountry(e.target.value)}
              >
                {SUPPORTED_COUNTRIES.map(c => (
                  <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
                ))}
              </select>
              <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            </div>
          </div>

          {/* Sex */}
          <div>
            <label className="label">Sexo</label>
            <div className="flex gap-1">
              {[
                { val: 'M',      label: '♂ Masculino' },
                { val: 'F',      label: '♀ Feminino' },
                { val: 'random', label: '⇄ Aleatório' },
              ].map(opt => (
                <button
                  key={opt.val}
                  onClick={() => setSex(opt.val)}
                  className={
                    'flex-1 py-2 px-1 rounded-md text-xs font-medium border transition-colors ' +
                    (sex === opt.val
                      ? 'bg-cyber-accent/15 text-cyber-accent border-cyber-accent/40'
                      : 'bg-cyber-panel text-slate-400 border-cyber-border hover:text-slate-200')
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Age range */}
          <div>
            <label className="label">Faixa etária</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                className="input text-center"
                value={minAge}
                min={16}
                max={maxAge}
                onChange={e => setMinAge(Math.max(16, Math.min(Number(e.target.value), maxAge)))}
              />
              <span className="text-slate-500 text-xs shrink-0">até</span>
              <input
                type="number"
                className="input text-center"
                value={maxAge}
                min={minAge}
                max={100}
                onChange={e => setMaxAge(Math.min(100, Math.max(Number(e.target.value), minAge)))}
              />
            </div>
          </div>

          {/* Quantity */}
          <div>
            <label className="label">Quantidade: <span className="text-cyber-accent font-mono">{qty}</span></label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={1}
                max={100}
                value={qty}
                onChange={e => setQty(Number(e.target.value))}
                className="flex-1 accent-cyan-400 cursor-pointer"
              />
              <input
                type="number"
                className="input w-16 text-center text-xs"
                value={qty}
                min={1}
                max={100}
                onChange={e => setQty(Math.max(1, Math.min(100, Number(e.target.value))))}
              />
            </div>
          </div>
        </div>

        <button
          onClick={generate}
          disabled={loading}
          className="btn-primary w-full justify-center gap-2 py-2.5"
        >
          {loading
            ? <><RefreshCw size={15} className="animate-spin" /> Gerando...</>
            : <><Users size={15} /> Gerar {qty} Persona{qty > 1 ? 's' : ''} — {selectedCountry?.flag} {selectedCountry?.name}</>
          }
        </button>
      </div>

      {/* Loading skeletons */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 mb-5">
          {Array.from({ length: Math.min(qty, 6) }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {/* Results */}
      {!loading && personas.length > 0 && (
        <>
          {/* Toolbar */}
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span className="badge bg-cyber-accent/15 text-cyber-accent border border-cyber-accent/25 text-xs font-mono">
                {personas.length} persona{personas.length > 1 ? 's' : ''}
              </span>
              <span className="text-xs text-slate-500">
                {selectedCountry?.flag} {selectedCountry?.name} ·{' '}
                {sex === 'M' ? 'Masculino' : sex === 'F' ? 'Feminino' : 'Aleatório'} ·{' '}
                {minAge}–{maxAge} anos
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={copyAll}
                className="btn-secondary text-xs gap-1.5"
              >
                {copied === 'all'
                  ? <><Check size={13} className="text-green-400" /> Copiado!</>
                  : <><Copy size={13} /> Copiar todas</>
                }
              </button>
              <button
                onClick={exportJSON}
                className="btn-secondary text-xs gap-1.5"
              >
                <FileJson size={13} />
                Exportar JSON
              </button>
            </div>
          </div>

          {/* Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {personas.map(p => (
              <PersonaCard
                key={p.id}
                persona={p}
                onSelect={setSelected}
                copied={copied}
                onCopy={copy}
              />
            ))}
          </div>
        </>
      )}

      {/* Empty state */}
      {!loading && personas.length === 0 && (
        <div className="card p-12 text-center">
          <div className="w-14 h-14 rounded-full bg-cyber-panel border border-cyber-border flex items-center justify-center mx-auto mb-4">
            <Users size={24} className="text-slate-600" />
          </div>
          <div className="text-slate-300 font-medium mb-1">Nenhuma persona gerada</div>
          <p className="text-sm text-slate-500 max-w-xs mx-auto">
            Configure as opções acima e clique em "Gerar Personas" para criar identidades fictícias para seus testes.
          </p>
        </div>
      )}

      {/* Detail modal */}
      {selected && (
        <DetailModal
          persona={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  )
}
