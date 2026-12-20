import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  Package,
  Users,
  ShieldCheck,
  LogOut,
  Wrench,
  Menu,
  X
} from 'lucide-react';
import { api, getToken, setToken } from './api';
import LoginView from './components/LoginView';
import DashboardView from './components/DashboardView';
import TicketsView from './components/TicketsView';
import InventoryView from './components/InventoryView';
import CustomersView from './components/CustomersView';
import UsersView from './components/UsersView';
import { RoleBadge } from './components/StatusBadge';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState('dashboard');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [openTicketId, setOpenTicketId] = useState(null);
  const [ticketSearchQuery, setTicketSearchQuery] = useState('');

  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    api.me()
      .then((res) => setUser(res.user))
      .catch(() => setToken(''))
      .finally(() => setChecking(false));
  }, []);

  function handleAuthSuccess(token, u) {
    setToken(token);
    setUser(u);
    setTab('dashboard');
  }

  function handleLogout() {
    setToken('');
    setUser(null);
    setTab('dashboard');
    setOpenTicketId(null);
  }

  function handleOpenTicketFromDashboard(id) {
    setOpenTicketId(id);
    setTab('tickets');
  }

  function handleViewCustomerOrders(name) {
    setTicketSearchQuery(name);
    setTab('tickets');
  }

  function handleCurrentUserUpdated(updated) {
    setUser((prev) => (prev ? { ...prev, ...updated } : updated));
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Iniciando TechDesk...
      </div>
    );
  }

  if (!user) {
    return <LoginView onAuthSuccess={handleAuthSuccess} />;
  }

  const navItems = [
    { id: 'dashboard', label: 'Panel', icon: LayoutDashboard, roles: ['admin', 'tecnico', 'cliente'] },
    { id: 'tickets', label: user.role === 'cliente' ? 'Mis Órdenes' : 'Órdenes / Tickets', icon: ClipboardList, roles: ['admin', 'tecnico', 'cliente'] },
    { id: 'inventory', label: 'Inventario', icon: Package, roles: ['admin', 'tecnico'] },
    { id: 'customers', label: 'Clientes', icon: Users, roles: ['admin', 'tecnico'] },
    { id: 'users', label: 'Usuarios', icon: ShieldCheck, roles: ['admin'] }
  ].filter((item) => item.roles.includes(user.role));

  return (
    <div className="min-h-screen flex bg-[#090d16] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-800/90 bg-slate-950/90 lg:sticky lg:top-0 lg:h-screen">
        <div className="px-5 py-5 border-b border-slate-800/80 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <div className="font-extrabold text-lg tracking-tight leading-none">
              Tech<span className="text-blue-400">Desk</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Helpdesk &amp; Inventario</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{user.name}</p>
            <p className="text-xs text-slate-400 truncate mb-1.5">{user.email}</p>
            <RoleBadge role={user.role} />
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-semibold py-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/95 sticky top-0 z-30">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-blue-400" />
            <span className="font-extrabold text-base">Tech<span className="text-blue-400">Desk</span></span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenu((v) => !v)}
            aria-label="Abrir menú"
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        {mobileMenu && (
          <div className="lg:hidden border-b border-slate-800 bg-slate-950 p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setTab(item.id); setMobileMenu(false); }}
                  className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium ${
                    tab === item.id ? 'bg-blue-600/20 text-blue-300' : 'text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-rose-300 mt-2 border-t border-slate-800 pt-3"
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {tab === 'dashboard' && (
            <DashboardView
              user={user}
              onOpenTicket={handleOpenTicketFromDashboard}
              onNavigate={setTab}
            />
          )}
          {tab === 'tickets' && (
            <TicketsView
              user={user}
              initialTicketId={openTicketId}
              onClearInitialTicket={() => setOpenTicketId(null)}
              initialSearchQuery={ticketSearchQuery}
              onClearInitialSearch={() => setTicketSearchQuery('')}
            />
          )}
          {tab === 'inventory' && <InventoryView user={user} />}
          {tab === 'customers' && (
            <CustomersView user={user} onViewCustomerOrders={handleViewCustomerOrders} />
          )}
          {tab === 'users' && (
            <UsersView currentUser={user} onCurrentUserUpdated={handleCurrentUserUpdated} />
          )}
        </main>
      </div>
    </div>
  );
}
