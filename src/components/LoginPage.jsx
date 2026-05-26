import { useState, useRef, useEffect } from 'react';
import { AlertTriangle, Lock, User, Zap, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api.js';

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // TOTP second step
  const [totpStep, setTotpStep] = useState(false);
  const [partialToken, setPartialToken] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const totpRef = useRef(null);

  useEffect(() => {
    if (totpStep && totpRef.current) totpRef.current.focus();
  }, [totpStep]);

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
