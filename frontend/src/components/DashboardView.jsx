import { useEffect, useState } from 'react';
import {
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  DollarSign,
  Package,
  Wrench,
  ArrowRight,
  Users
} from 'lucide-react';
import { api } from '../api';
import { formatMXN, formatDate, STATUS_META, STATUS_ORDER } from '../utils/format';
import { StatusBadge, PriorityBadge } from './StatusBadge';

export default function DashboardView({ user, onOpenTicket, onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.dashboard()
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 text-rose-300">
        Error cargando métricas: {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse" />
        ))}
      </div>
    );
  }

  const isClient = user.role === 'cliente';
  const statusMap = Object.fromEntries((data.byStatus || []).map((x) => [x.status, x.count]));
  const totalCount = Math.max(1, data.kpis.totalTickets || 0);

  const kpiCards = isClient
    ? [
        { label: 'Mis órdenes', value: data.kpis.totalTickets, icon: ClipboardList, accent: 'text-blue-400 bg-blue-500/15' },
        { label: 'En proceso', value: data.kpis.activeTickets, icon: Wrench, accent: 'text-indigo-400 bg-indigo-500/15' },
        { label: 'Listos para recoger', value: data.kpis.readyTickets, icon: CheckCircle2, accent: 'text-emerald-400 bg-emerald-500/15' },
        { label: 'Entregados', value: data.kpis.deliveredTickets, icon: Package, accent: 'text-teal-400 bg-teal-500/15' }
      ]
    : [
        {
          label: 'Órdenes activas',
          value: data.kpis.activeTickets,
          sub: `${data.kpis.urgentTickets} urgente(s)`,
          icon: ClipboardList,
          accent: 'text-blue-400 bg-blue-500/15'
        },
        {
          label: 'Listas / Entregadas',
          value: `${data.kpis.readyTickets} / ${data.kpis.deliveredTickets}`,
          sub: `${data.kpis.totalTickets} totales`,
          icon: CheckCircle2,
          accent: 'text-emerald-400 bg-emerald-500/15'
        },
        {
          label: 'Ingresos confirmados',
          value: formatMXN(data.kpis.revenueConfirmed),
          sub: `En cartera: ${formatMXN(data.kpis.revenuePipeline)}`,
          icon: DollarSign,
          accent: 'text-amber-400 bg-amber-500/15'
        },
        {
          label: 'Alertas de stock',
          value: data.kpis.lowStockCount,
          sub: `${data.kpis.skuCount} SKUs • ${data.kpis.customerCount} clientes`,
          icon: AlertTriangle,
          accent: data.kpis.lowStockCount > 0 ? 'text-rose-400 bg-rose-500/15' : 'text-emerald-400 bg-emerald-500/15'
        }
      ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Hola, {user.name.split(' ')[0]}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            {isClient
              ? 'Consulta el estado en tiempo real de tus equipos en revisión y reparación.'
              : 'Resumen operativo del taller: órdenes, carga técnica, ingresos e inventario.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('tickets')}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2.5 transition-colors cursor-pointer"
        >
          Ver órdenes
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* KPIs */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{card.label}</p>
                <p className="text-2xl font-extrabold text-white mt-2 truncate">{card.value}</p>
                {card.sub && <p className="text-xs text-slate-400 mt-1 truncate">{card.sub}</p>}
              </div>
              <div className={`p-2.5 rounded-xl shrink-0 ${card.accent}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Status Distribution */}
        <div className={`${isClient ? 'lg:col-span-12' : 'lg:col-span-7'} rounded-2xl border border-slate-800 bg-slate-900/75 p-5`}>
          <h3 className="text-sm font-bold text-white mb-4">Órdenes por estado</h3>
          <div className="space-y-3">
            {STATUS_ORDER.map((st) => {
              const count = statusMap[st] || 0;
              const pct = Math.round((count / totalCount) * 100);
              const meta = STATUS_META[st];
              return (
                <div key={st} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">{meta.label}</span>
                    <span className="text-slate-400 tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${meta.bar}`}
                      style={{ width: `${Math.max(count > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tech load & Low stock alerts */}
        {!isClient && (
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Users className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">Carga por técnico</h3>
              </div>
              <div className="space-y-2.5">
                {(data.techLoad || []).map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded-xl bg-slate-950/60 border border-slate-800 px-3.5 py-2.5">
                    <span className="text-sm font-medium text-slate-200">{t.name}</span>
                    <span className="text-xs font-semibold text-cyan-300 bg-cyan-500/15 border border-cyan-500/30 rounded-full px-2.5 py-0.5 tabular-nums">
                      {t.active_count} activa(s)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-bold text-white">Refacciones con bajo stock</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Ver todo
                </button>
              </div>
              {(data.lowStockParts || []).length === 0 ? (
                <p className="text-xs text-slate-400">Todo el inventario está por encima del mínimo.</p>
              ) : (
                <div className="space-y-2">
                  {data.lowStockParts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 border border-slate-800 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-200 truncate">{p.name}</p>
                        <p className="text-[11px] font-mono text-slate-500">{p.sku}</p>
                      </div>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-md shrink-0 tabular-nums ${
                        p.stock === 0 ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'
                      }`}>
                        {p.stock} / mín {p.min_stock}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Recent tickets */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h3 id="recent-orders-caption" className="text-sm font-bold text-white">Actividad reciente</h3>
          <button
            type="button"
            onClick={() => onNavigate('tickets')}
            className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
          >
            Ver todas
          </button>
        </div>
        <div tabIndex={0} role="region" aria-labelledby="recent-orders-caption" className="td-table-wrapper">
          <table className="td-table text-left text-xs">
            <thead className="bg-slate-950/90 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">Folio / Act.</th>
                <th className="px-3.5 py-2.5 font-semibold">Equipo</th>
                <th className="px-3.5 py-2.5 font-semibold">Cliente</th>
                <th className="px-3.5 py-2.5 font-semibold">Estado</th>
                <th className="px-3.5 py-2.5 font-semibold">Prioridad</th>
                <th className="px-3.5 py-2.5 font-semibold text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(data.recentTickets || []).map((t) => (
                <tr
                  key={t.id}
                  onClick={() => onOpenTicket(t.id)}
                  className="hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <th className="px-3.5 py-2.5 whitespace-nowrap bg-slate-900/95">
                    <div className="font-mono font-bold text-blue-400">{t.folio}</div>
                    <div className="font-sans font-normal text-[10px] text-slate-500 mt-0.5">{formatDate(t.updated_at)}</div>
                  </th>
                  <td data-label="Equipo" className="px-3.5 py-2.5 text-slate-200 whitespace-nowrap">
                    {t.brand} {t.model}
                  </td>
                  <td data-label="Cliente" className="px-3.5 py-2.5 text-slate-300 whitespace-nowrap">{t.customer_name}</td>
                  <td data-label="Estado" className="px-3.5 py-2.5"><StatusBadge status={t.status} /></td>
                  <td data-label="Prioridad" className="px-3.5 py-2.5"><PriorityBadge priority={t.priority} /></td>
                  <td data-label="Total" className="px-3.5 py-2.5 text-right font-semibold text-white tabular-nums whitespace-nowrap">
                    {formatMXN(t.total_cost)}
                  </td>
                </tr>
              ))}
              {(data.recentTickets || []).length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">
                    No hay órdenes registradas todavía.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
