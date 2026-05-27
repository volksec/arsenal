import { useState, useEffect, useCallback } from 'react'
import { Lock, Unlock, Plus, Trash2, Eye, EyeOff, Copy, Check, KeyRound, ShieldCheck } from 'lucide-react'
import PageHeader from './PageHeader.jsx'

const VAULT_KEY = 'pa::vault::data'
const SALT_KEY  = 'pa::vault::salt'

// --- Web Crypto helpers ---

async function deriveKey(password, salt) {
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 200_000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

async function encrypt(plaintext, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const enc = new TextEncoder()
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plaintext))
  const combined = new Uint8Array(iv.byteLength + ct.byteLength)
  combined.set(iv, 0)
  combined.set(new Uint8Array(ct), iv.byteLength)
  return btoa(String.fromCharCode(...combined))
}

async function decrypt(b64, key) {
  const combined = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
  const iv = combined.slice(0, 12)
  const ct = combined.slice(12)
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)
  return new TextDecoder().decode(pt)
}

function getSalt() {
  let s = localStorage.getItem(SALT_KEY)
  if (!s) {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    s = btoa(String.fromCharCode(...bytes))
    localStorage.setItem(SALT_KEY, s)
  }
  return Uint8Array.from(atob(s), c => c.charCodeAt(0))
}

// --- UI ---

function CredCard({ cred, onDelete }) {
  const [show, setShow] = useState(false)
  const [copied, setCopied] = useState(null)

  function copy(val, field) {
    navigator.clipboard.writeText(val).catch(() => {})
    setCopied(field)
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <div className="card p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-medium text-slate-200 text-sm">{cred.label}</div>
          {cred.url && <div className="text-xs text-slate-500 font-mono mt-0.5">{cred.url}</div>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setShow(s => !s)}
            className="btn-ghost p-1.5"
            title={show ? 'Ocultar' : 'Revelar'}
          >
            {show ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
          <button onClick={() => onDelete(cred.id)} className="btn-ghost p-1.5 text-red-500/60 hover:text-red-400">
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        {cred.username && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 w-16 shrink-0">Usuário</span>
            <span className="text-xs font-mono text-slate-300 flex-1 truncate">
              {show ? cred.username : '••••••••'}
            </span>
            <button onClick={() => copy(cred.username, 'user')} className="btn-ghost p-1 text-xs">
              {copied === 'user' ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
            </button>
          </div>
        )}
        {cred.password && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 w-16 shrink-0">Senha</span>
            <span className="text-xs font-mono text-slate-300 flex-1 truncate">
              {show ? cred.password : '••••••••'}
            </span>
            <button onClick={() => copy(cred.password, 'pass')} className="btn-ghost p-1 text-xs">
              {copied === 'pass' ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
            </button>
          </div>
        )}
        {cred.token && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 w-16 shrink-0">Token</span>
            <span className="text-xs font-mono text-slate-300 flex-1 truncate max-w-xs">
              {show ? cred.token : '••••••••••••••••'}
            </span>
            <button onClick={() => copy(cred.token, 'tok')} className="btn-ghost p-1 text-xs">
              {copied === 'tok' ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
            </button>
          </div>
        )}
        {cred.notes && show && (
          <div className="text-xs text-slate-400 bg-cyber-panel/40 rounded p-2 font-mono whitespace-pre-wrap">{cred.notes}</div>
        )}
      </div>
    </div>
  )
}

const EMPTY_FORM = { label: '', url: '', username: '', password: '', token: '', notes: '' }

export default function Vault() {
  const [locked, setLocked] = useState(true)
  const [masterPw, setMasterPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [cryptoKey, setCryptoKey] = useState(null)
  const [creds, setCreds] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const isFirstSetup = !localStorage.getItem(VAULT_KEY)

  const saveEncrypted = useCallback(async (list, key) => {
    const json = JSON.stringify(list)
    const enc = await encrypt(json, key)
    localStorage.setItem(VAULT_KEY, enc)
  }, [])

  async function unlock() {
    if (!masterPw) return
    if (isFirstSetup && masterPw !== confirmPw) {
      setError('As senhas não coincidem.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const salt = getSalt()
      const key = await deriveKey(masterPw, salt)

      if (isFirstSetup) {
        setCryptoKey(key)
        setCreds([])
        await saveEncrypted([], key)
        setLocked(false)
      } else {
        const raw = localStorage.getItem(VAULT_KEY)
        const json = await decrypt(raw, key)
        setCryptoKey(key)
        setCreds(JSON.parse(json))
        setLocked(false)
      }
    } catch {
      setError('Senha incorreta ou dados corrompidos.')
    } finally {
      setBusy(false)
    }
  }

  function lock() {
    setLocked(true)
    setCryptoKey(null)
    setCreds([])
    setMasterPw('')
    setConfirmPw('')
    setShowForm(false)
  }

  async function addCred() {
    if (!form.label.trim()) return
    const newList = [...creds, { ...form, id: crypto.randomUUID() }]
    setCreds(newList)
    await saveEncrypted(newList, cryptoKey)
    setForm(EMPTY_FORM)
    setShowForm(false)
  }

  async function deleteCred(id) {
    const newList = creds.filter(c => c.id !== id)
    setCreds(newList)
    await saveEncrypted(newList, cryptoKey)
  }

  if (locked) {
    return (
      <>
        <PageHeader
          icon={Lock}
          title="Vault de Credenciais"
          subtitle="Armazenamento local criptografado com AES-256-GCM. Os dados nunca saem do dispositivo."
        />
        <div className="max-w-md mx-auto mt-8 card p-6 space-y-4">
          <div className="flex items-center gap-3 text-cyber-accent mb-2">
            <ShieldCheck size={24} />
            <span className="font-semibold">{isFirstSetup ? 'Criar novo vault' : 'Desbloquear vault'}</span>
          </div>
          {isFirstSetup && (
            <div className="text-xs text-slate-400 bg-cyber-panel/50 rounded p-2">
              Primeira utilização. Defina uma senha mestre para proteger o vault. Esta senha não é recuperável.
            </div>
          )}
          <div>
            <label className="text-xs text-slate-400 block mb-1">Senha Mestre</label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                className="input w-full pr-10"
                placeholder="Senha mestre…"
                value={masterPw}
                onChange={e => setMasterPw(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !isFirstSetup && unlock()}
                autoFocus
              />
              <button
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                onClick={() => setShowPw(s => !s)}
                type="button"
              >
                {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
          {isFirstSetup && (
            <div>
              <label className="text-xs text-slate-400 block mb-1">Confirmar Senha</label>
              <input
                type={showPw ? 'text' : 'password'}
                className="input w-full"
                placeholder="Repita a senha…"
                value={confirmPw}
                onChange={e => setConfirmPw(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && unlock()}
              />
            </div>
          )}
          {error && <p className="text-xs text-red-400">{error}</p>}
          <button
            onClick={unlock}
            disabled={busy || !masterPw}
            className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? <span className="animate-spin">⟳</span> : <Unlock size={15} />}
            {isFirstSetup ? 'Criar Vault' : 'Desbloquear'}
          </button>
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        icon={KeyRound}
        title="Vault de Credenciais"
        subtitle={`${creds.length} credencial${creds.length !== 1 ? 'is' : ''} — criptografado com AES-256-GCM`}
      />

      <div className="flex items-center gap-3 mb-4">
        <button
          onClick={() => setShowForm(s => !s)}
          className="btn-primary flex items-center gap-2"
        >
          <Plus size={15} />
          Nova Credencial
        </button>
        <button onClick={lock} className="btn-ghost flex items-center gap-2 text-sm ml-auto text-slate-500">
          <Lock size={14} />
          Bloquear
        </button>
      </div>

      {showForm && (
        <div className="card p-4 mb-4 space-y-3 border-cyber-accent/20">
          <div className="text-sm font-semibold text-slate-200">Nova Credencial</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { key: 'label', label: 'Label *', placeholder: 'ex: AWS Root Account' },
              { key: 'url', label: 'URL / Host', placeholder: 'https://console.aws.amazon.com' },
              { key: 'username', label: 'Usuário', placeholder: 'admin' },
              { key: 'password', label: 'Senha', placeholder: '••••••' },
              { key: 'token', label: 'Token / API Key', placeholder: 'sk-...' },
            ].map(({ key, label, placeholder }) => (
              <div key={key}>
                <label className="text-xs text-slate-400 block mb-1">{label}</label>
                <input
                  className="input w-full text-sm"
                  type={key === 'password' ? 'password' : 'text'}
                  placeholder={placeholder}
                  value={form[key]}
                  onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Notas</label>
            <textarea
              className="input w-full text-sm resize-none"
              rows={2}
              placeholder="Notas adicionais…"
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            />
          </div>
          <div className="flex gap-2">
            <button onClick={addCred} disabled={!form.label.trim()} className="btn-primary flex items-center gap-1 disabled:opacity-50">
              <Plus size={14} /> Salvar
            </button>
            <button onClick={() => { setShowForm(false); setForm(EMPTY_FORM) }} className="btn-ghost text-sm">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {creds.length === 0 ? (
        <div className="text-center py-16 text-slate-600">
          <KeyRound className="w-10 h-10 mx-auto mb-3 opacity-20" />
          <p className="text-sm">Nenhuma credencial salva.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {creds.map(c => <CredCard key={c.id} cred={c} onDelete={deleteCred} />)}
        </div>
      )}
    </>
  )
}
