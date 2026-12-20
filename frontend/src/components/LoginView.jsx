import { useState } from 'react';
import { Wrench, ShieldCheck, UserCheck, Users, ArrowRight, Loader2 } from 'lucide-react';
import { api } from '../api';

const DEMO_ACCOUNTS = [
  { label: 'Administrador', email: 'admin@techdesk.mx', pass: 'Admin123!', icon: ShieldCheck, color: 'text-violet-300 border-violet-500/30 hover:bg-violet-500/10' },
  { label: 'Técnico', email: 'carlos@techdesk.mx', pass: 'Tecnico123!', icon: Wrench, color: 'text-cyan-300 border-cyan-500/30 hover:bg-cyan-500/10' },
  { label: 'Cliente', email: 'cliente@techdesk.mx', pass: 'Cliente123!', icon: Users, color: 'text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/10' }
];

export default function LoginView({ onAuthSuccess }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('admin@techdesk.mx');
  const [password, setPassword] = useState('Admin123!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = mode === 'login'
        ? await api.login(email, password)
        : await api.register({ name, email, password, phone, company });
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(acc) {
    setMode('login');
    setEmail(acc.email);
    setPassword(acc.pass);
    setError('');
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.22),_transparent_55%),#090d16] flex items-center justify-center p-4">
      <div className="w-full max-w-5xl grid lg:grid-cols-12 rounded-3xl border border-slate-800 bg-slate-900/80 backdrop-blur-xl shadow-2xl overflow-hidden">
        {/* Left Hero */}
        <div className="lg:col-span-6 p-8 sm:p-10 bg-gradient-to-br from-blue-600/20 via-slate-900 to-slate-950 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col justify-between gap-8">
          <div>
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-semibold mb-6">
              <Wrench className="w-3.5 h-3.5" />
              Sistema Helpdesk &amp; Inventario
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
              Tech<span className="text-blue-400">Desk</span>
            </h1>
            <p className="mt-3 text-slate-300 leading-relaxed text-sm sm:text-base">
              Plataforma full-stack para control de tickets de soporte técnico, órdenes de servicio con PDF imprimible,
              descuento automático de refacciones y panel de métricas por rol.
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Accesos de demostración (clic para autocompletar)
            </p>
            <div className="grid gap-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => fillDemo(acc)}
                    className={`flex items-center justify-between gap-3 rounded-xl border bg-slate-950/60 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${acc.color}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">{acc.label}</div>
                        <div className="text-xs text-slate-400 truncate">{acc.email}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono bg-slate-900 border border-slate-700 px-2 py-0.5 rounded text-slate-300 shrink-0">
                      {acc.pass}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Form */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div className="flex gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800 mb-6">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Registrarse (Cliente)
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Nombre completo</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. María López"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Teléfono</label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="222-000-0000"
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Empresa (opcional)</label>
                    <input
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="Particular"
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Correo electrónico</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@techdesk.mx"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Contraseña</label>
              <input
                type="password"
                required
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-semibold py-2.5 transition-colors cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
              {mode === 'login' ? 'Entrar al panel' : 'Crear cuenta de cliente'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
