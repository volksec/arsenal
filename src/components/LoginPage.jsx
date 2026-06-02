import { useState, useRef, useEffect } from 'react';
import { AlertTriangle, Lock, User, Zap, Eye, EyeOff, ShieldCheck, Loader2 } from 'lucide-react';
import { api } from '../lib/api.js';

// Google and GitHub SVG icons
function GoogleIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
      <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z"/>
    </svg>
  )
}

export default function LoginPage({ onLogin }) {
  const [username, setUsername]         = useState('');
  const [password, setPassword]         = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState('');
  const [ssoProviders, setSsoProviders] = useState({ google: false, github: false });
  const [ssoLoading, setSsoLoading]     = useState('');

  // TOTP second step
  const [totpStep, setTotpStep]           = useState(false);
  const [partialToken, setPartialToken]   = useState('');
  const [totpCode, setTotpCode]           = useState('');
  const totpRef                           = useRef(null);

  // On mount: check available SSO providers + handle SSO callback token in URL hash
  useEffect(() => {
    if (totpStep && totpRef.current) totpRef.current.focus();
  }, [totpStep]);

  useEffect(() => {
    // Check SSO providers
    fetch('/api/auth/sso/providers')
      .then(r => r.json())
      .then(d => setSsoProviders(d))
      .catch(() => {})

    // Handle SSO callback: /api/auth/sso/{provider}/callback redirects to /#sso_token=JWT
    const hash = window.location.hash
    if (hash.includes('sso_token=')) {
      const params = new URLSearchParams(hash.replace('#', ''))
      const token = params.get('sso_token')
      const ssoUser = params.get('sso_user')
      if (token) {
        // Clear hash
        window.history.replaceState(null, '', window.location.pathname)
        localStorage.setItem('pa::auth::token', token)
        // Fetch user info
        fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
          .then(r => r.json())
          .then(user => {
            localStorage.setItem('pa::auth::user', JSON.stringify(user))
            onLogin(user)
          })
          .catch(() => setError('SSO login succeeded but failed to fetch user info.'))
      }
    } else if (hash.includes('sso_error=')) {
      const params = new URLSearchParams(hash.replace('#', ''))
      const err = params.get('sso_error') || 'unknown'
      window.history.replaceState(null, '', window.location.pathname)
      setError(`SSO login failed: ${err.replace(/_/g, ' ')}`)
    }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.login(username.trim(), password);
      if (data.requires_totp) {
        setPartialToken(data.partial_token);
        setTotpStep(true);
        return;
      }
      localStorage.setItem('pa::auth::user', JSON.stringify(data.user));
      onLogin(data.user);
    } catch (err) {
      setError(err.message || 'Login failed. Check credentials and try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleTotpSubmit(e) {
    e.preventDefault();
    if (!totpCode.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.totpVerify(partialToken, totpCode.trim());
      localStorage.setItem('pa::auth::user', JSON.stringify(data.user));
      onLogin(data.user);
    } catch (err) {
      setError(err.message || 'Invalid 2FA code.');
      setTotpCode('');
    } finally {
      setLoading(false);
    }
  }

  function handleSsoLogin(provider) {
    setSsoLoading(provider)
    // Redirect to backend SSO initiation endpoint
    window.location.href = `/api/auth/sso/${provider}`
  }

  const hasSso = ssoProviders.google || ssoProviders.github

  return (
    <div className="min-h-screen bg-cyber-bg flex items-center justify-center p-4">
      <div
        className="fixed inset-0 opacity-5 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(#22d3ee 1px, transparent 1px), linear-gradient(90deg, #22d3ee 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />

      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-cyber-card border border-cyber-accent/40 mb-4 shadow-lg"
            style={{ boxShadow: '0 0 24px rgba(34,211,238,0.2)' }}>
            <Zap className="w-8 h-8 text-cyber-accent" />
          </div>
          <h1 className="text-3xl font-bold text-slate-100 tracking-tight">
            Pentest<span className="text-cyber-accent">Arsenal</span>
          </h1>
          <p className="text-slate-500 mt-1 text-sm">Professional Recon Automation Platform</p>
        </div>

        <div className="card border border-cyber-border">
          <div className="p-6">
            {!totpStep ? (
              <>
                <h2 className="text-lg font-semibold text-slate-200 mb-6">Sign In</h2>

                {error && (
                  <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-5 animate-fade-in">
                    <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
                    <p className="text-red-400 text-sm">{error}</p>
                  </div>
                )}

                {/* SSO Buttons */}
                {hasSso && (
                  <div className="space-y-2 mb-5">
                    {ssoProviders.google && (
                      <button
                        onClick={() => handleSsoLogin('google')}
                        disabled={!!ssoLoading}
                        className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 border border-cyber-border rounded-lg text-sm text-slate-300 hover:bg-cyber-panel hover:border-slate-500 transition-colors disabled:opacity-60"
                      >
                        {ssoLoading === 'google' ? <Loader2 size={16} className="animate-spin" /> : <GoogleIcon />}
                        Entrar com Google
                      </button>
                    )}
                    {ssoProviders.github && (
                      <button
                        onClick={() => handleSsoLogin('github')}
                        disabled={!!ssoLoading}
                        className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 border border-cyber-border rounded-lg text-sm text-slate-300 hover:bg-cyber-panel hover:border-slate-500 transition-colors disabled:opacity-60"
                      >
                        {ssoLoading === 'github' ? <Loader2 size={16} className="animate-spin" /> : <GitHubIcon />}
                        Entrar com GitHub
                      </button>
                    )}
                    <div className="flex items-center gap-3 py-1">
                      <div className="flex-1 h-px bg-cyber-border" />
                      <span className="text-[11px] text-slate-600">ou</span>
                      <div className="flex-1 h-px bg-cyber-border" />
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="label">Username</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                      <input
                        className="input pl-10 w-full"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="admin"
                        autoComplete="username"
                        autoFocus
                        disabled={loading}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="label">Password</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                      <input
                        className="input pl-10 pr-10 w-full"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        autoComplete="current-password"
                        disabled={loading}
                      />
                      <button
                        type="button"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                        onClick={() => setShowPassword((v) => !v)}
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="btn-primary w-full flex items-center justify-center gap-2 mt-2"
                    disabled={loading || !username.trim() || !password}
                  >
                    {loading ? (
                      <>
                        <span className="w-4 h-4 border-2 border-slate-900/40 border-t-slate-900 rounded-full animate-spin" />
                        Authenticating...
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" />
                        Sign In
                      </>
                    )}
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 mb-6">
                  <ShieldCheck className="w-5 h-5 text-cyber-accent" />
                  <h2 className="text-lg font-semibold text-slate-200">Two-Factor Auth</h2>
                </div>
                <p className="text-sm text-slate-400 mb-5">
                  Enter the 6-digit code from your authenticator app.
                </p>

                {error && (
                  <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-5 animate-fade-in">
                    <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
                    <p className="text-red-400 text-sm">{error}</p>
                  </div>
                )}

                <form onSubmit={handleTotpSubmit} className="space-y-4">
                  <div>
                    <label className="label">Authenticator Code</label>
                    <input
                      ref={totpRef}
                      className="input w-full text-center font-mono text-xl tracking-widest"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="000000"
                      disabled={loading}
                    />
                  </div>

                  <button
                    type="submit"
                    className="btn-primary w-full flex items-center justify-center gap-2"
                    disabled={loading || totpCode.length < 6}
                  >
                    {loading ? (
                      <span className="w-4 h-4 border-2 border-slate-900/40 border-t-slate-900 rounded-full animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    Verify
                  </button>

                  <button
                    type="button"
                    className="w-full text-xs text-slate-600 hover:text-slate-400 transition-colors"
                    onClick={() => { setTotpStep(false); setPartialToken(''); setTotpCode(''); setError(''); }}
                  >
                    ← Back to login
                  </button>
                </form>
              </>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6">
          Authorized personnel only &mdash; all activity is logged
        </p>
      </div>
    </div>
  );
}
