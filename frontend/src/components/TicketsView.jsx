import { useEffect, useState } from 'react';
import { Plus, Search, FileSpreadsheet, Printer, Loader2 } from 'lucide-react';
import { api } from '../api';
import {
  STATUS_META,
  STATUS_ORDER,
  PRIORITY_META,
  DEVICE_TYPES,
  formatMXN,
  formatDate
} from '../utils/format';
import { exportTicketsXlsx, printServiceOrder } from '../utils/export';
import { StatusBadge, PriorityBadge } from './StatusBadge';
import StyledSelect from './StyledSelect';
import Modal from './Modal';
import TicketDetailModal from './TicketDetailModal';

export default function TicketsView({ user, initialTicketId, onClearInitialTicket, initialSearchQuery, onClearInitialSearch }) {
  const [tickets, setTickets] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [inventoryParts, setInventoryParts] = useState([]);

  const [q, setQ] = useState(initialSearchQuery || '');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [priorityFilter, setPriorityFilter] = useState('todas');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState(initialTicketId || null);
  const [exporting, setExporting] = useState(false);

  const canManage = user.role === 'admin' || user.role === 'tecnico';

  const [form, setForm] = useState({
    customer_id: '',
    assigned_to: '',
    device_type: 'Laptop',
    brand: '',
    model: '',
    serial_number: '',
    accessories: '',
    issue_description: '',
    priority: 'media',
    labor_cost: '',
    warranty_days: 30
  });

  useEffect(() => {
    if (initialTicketId) {
      setSelectedId(initialTicketId);
      onClearInitialTicket?.();
    }
  }, [initialTicketId, onClearInitialTicket]);

  useEffect(() => {
    if (initialSearchQuery) {
      setQ(initialSearchQuery);
      setStatusFilter('todos');
      setPriorityFilter('todas');
      onClearInitialSearch?.();
    }
  }, [initialSearchQuery, onClearInitialSearch]);

  async function loadTickets() {
    setLoading(true);
    setError('');
    try {
      const res = await api.listTickets({
        q: q.trim(),
        status: statusFilter,
        priority: priorityFilter
      });
      setTickets(res.tickets || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadSupportData() {
    if (!canManage) return;
    try {
      const [cRes, tRes, iRes] = await Promise.all([
        api.listCustomers(),
        api.listTechnicians(),
        api.listInventory()
      ]);
      setCustomers(cRes.customers || []);
      setTechnicians(tRes.technicians || []);
      setInventoryParts(iRes.parts || []);
    } catch {}
  }

  useEffect(() => {
    loadSupportData();
  }, [canManage]);

  useEffect(() => {
    const timer = setTimeout(loadTickets, 160);
    return () => clearTimeout(timer);
  }, [q, statusFilter, priorityFilter]);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await api.createTicket({
        ...form,
        customer_id: canManage ? Number(form.customer_id) : undefined,
        assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
        labor_cost: Number(form.labor_cost) || 0,
        warranty_days: Number(form.warranty_days) || 30
      });
      setShowCreate(false);
      setForm({
        customer_id: '',
        assigned_to: '',
        device_type: 'Laptop',
        brand: '',
        model: '',
        serial_number: '',
        accessories: '',
        issue_description: '',
        priority: 'media',
        labor_cost: '',
        warranty_days: 30
      });
      await loadTickets();
      setSelectedId(res.ticket.id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleQuickPrint(e, id) {
    e.stopPropagation();
    try {
      const res = await api.getTicket(id);
      const ok = printServiceOrder(res.ticket);
      if (!ok) setError('Tu navegador bloqueó la ventana emergente. Permite pop-ups para imprimir o guardar en PDF.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleExportExcel() {
    setExporting(true);
    setError('');
    try {
      await exportTicketsXlsx(tickets);
    } catch (err) {
      setError(`No se pudo generar el archivo Excel: ${err.message}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            {canManage ? 'Tickets y Órdenes de Servicio' : 'Mis Órdenes de Servicio'}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            {tickets.length} orden(es) mostrada(s)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tickets.length > 0 && (
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-60 text-emerald-200 text-sm font-semibold px-3.5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              {exporting ? 'Generando...' : 'Exportar Excel (.xlsx)'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nueva orden
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por folio, cliente, marca, modelo, serie..."
            className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="md:col-span-3">
          <StyledSelect
            aria-label="Filtrar por estado"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="todos">Todos los estados</option>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>{STATUS_META[s].label}</option>
            ))}
          </StyledSelect>
        </div>
        <div className="md:col-span-3">
          <StyledSelect
            aria-label="Filtrar por prioridad"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="todas">Todas las prioridades</option>
            {Object.entries(PRIORITY_META).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </StyledSelect>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 overflow-hidden">
        <div tabIndex={0} role="region" aria-label="Lista de órdenes de servicio" className="td-table-wrapper">
          <table className="td-table text-left text-xs">
            <thead className="bg-slate-950/90 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-2.5 py-2.5 font-semibold">Folio / Fecha</th>
                <th className="px-2.5 py-2.5 font-semibold">Cliente</th>
                <th className="px-2.5 py-2.5 font-semibold">Equipo</th>
                <th className="px-2.5 py-2.5 font-semibold">Técnico</th>
                <th className="px-2.5 py-2.5 font-semibold">Estado</th>
                <th className="px-2.5 py-2.5 font-semibold text-right">Total</th>
                <th className="px-2.5 py-2.5 font-semibold text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading && tickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">Cargando órdenes...</td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No se encontraron órdenes con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => setSelectedId(t.id)}
                    className="hover:bg-slate-800/45 transition-colors cursor-pointer"
                  >
                    <th className="px-2.5 py-2.5 whitespace-nowrap bg-slate-900/95">
                      <div className="font-mono font-bold text-blue-400">{t.folio}</div>
                      <div className="font-sans font-normal text-[10px] text-slate-500 mt-0.5">{formatDate(t.created_at)}</div>
                    </th>
                    <td data-label="Cliente" className="px-2.5 py-2.5 text-slate-200">
                      <div className="min-w-0">
                        <div className="font-medium truncate max-w-[140px]">{t.customer_name}</div>
                        {t.customer_company && (
                          <div className="text-[10px] text-slate-500 truncate max-w-[140px]">{t.customer_company}</div>
                        )}
                      </div>
                    </td>
                    <td data-label="Equipo" className="px-2.5 py-2.5 text-slate-300">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-200 truncate max-w-[140px]">{t.brand} {t.model}</div>
                        <div className="text-[10px] text-slate-500">{t.device_type}</div>
                      </div>
                    </td>
                    <td data-label="Técnico" className="px-2.5 py-2.5 text-slate-300 whitespace-nowrap">
                      {t.tech_name ? t.tech_name.split(' ')[0] : <span className="text-slate-500 italic">Sin asignar</span>}
                    </td>
                    <td data-label="Estado" className="px-2.5 py-2.5">
                      <div className="flex flex-col items-end sm:items-start gap-1">
                        <StatusBadge status={t.status} />
                        <PriorityBadge priority={t.priority} />
                      </div>
                    </td>
                    <td data-label="Total" className="px-2.5 py-2.5 text-right font-semibold text-white tabular-nums whitespace-nowrap">
                      {formatMXN(t.total_cost)}
                    </td>
                    <td data-label="PDF" className="px-2.5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => handleQuickPrint(e, t.id)}
                        title="Imprimir orden PDF"
                        aria-label={`Imprimir ${t.folio}`}
                        className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Ticket Modal */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Registrar nueva orden de servicio"
        maxWidth="680px"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {canManage && (
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Cliente *</label>
                <select
                  required
                  autoFocus
                  value={form.customer_id}
                  onChange={(e) => setForm({ ...form, customer_id: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Selecciona un cliente...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.company ? ` (${c.company})` : ''}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Técnico asignado</label>
                <select
                  value={form.assigned_to}
                  onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Sin asignar</option>
                  {technicians.map((tech) => (
                    <option key={tech.id} value={tech.id}>{tech.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Tipo de equipo *</label>
              <select
                value={form.device_type}
                onChange={(e) => setForm({ ...form, device_type: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {DEVICE_TYPES.map((dt) => <option key={dt} value={dt}>{dt}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Marca *</label>
              <input
                required
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="Dell, HP, Lenovo..."
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Modelo *</label>
              <input
                required
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Latitude 5420"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">No. Serie</label>
              <input
                value={form.serial_number}
                onChange={(e) => setForm({ ...form, serial_number: e.target.value })}
                placeholder="Opcional"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Accesorios recibidos</label>
              <input
                value={form.accessories}
                onChange={(e) => setForm({ ...form, accessories: e.target.value })}
                placeholder="Cargador, maletín, cable..."
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Descripción de la falla *</label>
            <textarea
              required
              rows={3}
              value={form.issue_description}
              onChange={(e) => setForm({ ...form, issue_description: e.target.value })}
              placeholder="Describe qué problema presenta el equipo..."
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className={`grid ${canManage ? 'sm:grid-cols-3' : 'sm:grid-cols-1'} gap-3`}>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Prioridad</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {Object.entries(PRIORITY_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            {canManage && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Mano de obra est. (MXN)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.labor_cost}
                    onChange={(e) => setForm({ ...form, labor_cost: e.target.value })}
                    placeholder="0.00"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Garantía (días)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.warranty_days}
                    onChange={(e) => setForm({ ...form, warranty_days: e.target.value })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              Crear orden
            </button>
          </div>
        </form>
      </Modal>

      <TicketDetailModal
        ticketId={selectedId}
        user={user}
        technicians={technicians}
        inventoryParts={inventoryParts}
        onClose={() => setSelectedId(null)}
        onUpdated={loadTickets}
        onInventoryChanged={loadSupportData}
      />
    </div>
  );
}
