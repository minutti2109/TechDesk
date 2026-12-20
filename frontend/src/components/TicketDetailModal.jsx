import { useEffect, useState } from 'react';
import {
  Printer,
  Save,
  Plus,
  Trash2,
  Send,
  Wrench,
  Package,
  MessageSquare,
  Lock,
  Check,
  Edit3
} from 'lucide-react';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';
import StyledSelect from './StyledSelect';
import { StatusBadge, PriorityBadge } from './StatusBadge';
import { api } from '../api';
import { formatMXN, formatDate, STATUS_META, STATUS_ORDER, PRIORITY_META, DEVICE_TYPES } from '../utils/format';
import { printServiceOrder } from '../utils/export';

const STEP_FLOW = ['recibido', 'diagnostico', 'en_reparacion', 'listo', 'entregado'];

export default function TicketDetailModal({
  ticketId,
  user,
  technicians,
  inventoryParts,
  onClose,
  onUpdated,
  onInventoryChanged
}) {
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Editable fields (admin / tecnico)
  const [status, setStatus] = useState('recibido');
  const [priority, setPriority] = useState('media');
  const [assignedTo, setAssignedTo] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [laborCost, setLaborCost] = useState(0);
  const [warrantyDays, setWarrantyDays] = useState(30);
  const [deviceType, setDeviceType] = useState('Laptop');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [accessories, setAccessories] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [editEquip, setEditEquip] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add part form
  const [partId, setPartId] = useState('');
  const [partQty, setPartQty] = useState(1);

  // Comments
  const [comment, setComment] = useState('');
  const [isInternal, setIsInternal] = useState(false);

  const canEdit = user.role === 'admin' || user.role === 'tecnico';

  useEffect(() => {
    if (!ticketId) {
      setTicket(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    setNotice('');
    api.getTicket(ticketId)
      .then((res) => {
        if (!active) return;
        applyTicket(res.ticket);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [ticketId]);

  function applyTicket(t) {
    setTicket(t);
    setStatus(t.status);
    setPriority(t.priority);
    setAssignedTo(t.assigned_to ? String(t.assigned_to) : '');
    setDiagnosis(t.diagnosis || '');
    setLaborCost(Number(t.labor_cost || 0));
    setWarrantyDays(Number(t.warranty_days || 30));
    setDeviceType(t.device_type || 'Laptop');
    setBrand(t.brand || '');
    setModel(t.model || '');
    setSerialNumber(t.serial_number || '');
    setAccessories(t.accessories || '');
    setIssueDescription(t.issue_description || '');
    setEditEquip(false);
  }

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2800);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api.updateTicket(ticket.id, {
        status,
        priority,
        assigned_to: assignedTo ? Number(assignedTo) : null,
        diagnosis,
        labor_cost: Number(laborCost) || 0,
        warranty_days: Number(warrantyDays) || 0,
        device_type: deviceType,
        brand: brand.trim(),
        model: model.trim(),
        serial_number: serialNumber.trim(),
        accessories: accessories.trim(),
        issue_description: issueDescription.trim()
      });
      applyTicket(res.ticket);
      flash('Orden actualizada correctamente.');
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddPart(e) {
    e.preventDefault();
    if (!partId) return;
    setError('');
    try {
      const res = await api.addTicketPart(ticket.id, Number(partId), Number(partQty) || 1);
      applyTicket(res.ticket);
      setPartId('');
      setPartQty(1);
      flash('Refacción agregada y descontada del inventario.');
      onUpdated();
      onInventoryChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRemovePart(lineId) {
    setError('');
    try {
      const res = await api.removeTicketPart(ticket.id, lineId);
      applyTicket(res.ticket);
      flash('Refacción devuelta al inventario.');
      onUpdated();
      onInventoryChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleComment(e) {
    e.preventDefault();
    if (!comment.trim()) return;
    setError('');
    try {
      const res = await api.addComment(ticket.id, comment.trim(), isInternal);
      applyTicket(res.ticket);
      setComment('');
      setIsInternal(false);
      onUpdated();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteTicketConfirmed() {
    try {
      await api.deleteTicket(ticket.id);
      setConfirmDelete(false);
      onUpdated();
      onInventoryChanged?.();
      onClose();
    } catch (err) {
      setConfirmDelete(false);
      setError(err.message);
    }
  }

  const currentStepIdx = ticket
    ? (ticket.status === 'espera_refaccion' ? 2 : STEP_FLOW.indexOf(ticket.status))
    : -1;

  return (
    <Modal
      open={Boolean(ticketId)}
      onClose={() => { setError(''); setNotice(''); onClose(); }}
      title={ticket ? `Orden ${ticket.folio} — ${ticket.brand} ${ticket.model}` : 'Detalle de orden'}
      maxWidth="920px"
    >
      {loading && <div className="py-12 text-center text-slate-400">Cargando orden...</div>}

      {error && (
        <div role="alert" className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      {ticket && (
        <div className="space-y-6">
          {/* Top summary bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/70 border border-slate-800 p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              <span className="text-xs text-slate-400">
                Creada: {formatDate(ticket.created_at)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const ok = printServiceOrder(ticket);
                  if (!ok) setError('Tu navegador bloqueó la ventana emergente. Permite pop-ups para imprimir o guardar en PDF.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold px-3 py-2 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Orden PDF / Imprimir
              </button>
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  title="Eliminar orden"
                  aria-label="Eliminar orden"
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold px-2.5 py-2 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Visual Status Progress Stepper */}
          {ticket.status !== 'cancelado' && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/40 px-4 py-3">
              <div className="grid grid-cols-5 gap-1 sm:gap-2">
                {STEP_FLOW.map((step, i) => {
                  const done = currentStepIdx > i;
                  const active = currentStepIdx === i;
                  return (
                    <div key={step} className="flex flex-col items-center text-center gap-1.5 min-w-0">
                      <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[11px] font-bold border transition-colors ${
                        done
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : active
                            ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/30'
                            : 'bg-slate-900 border-slate-700 text-slate-500'
                      }`}>
                        {done ? <Check className="w-3.5 h-3.5" /> : i + 1}
                      </div>
                      <span className={`text-[10px] leading-tight truncate w-full ${
                        active ? 'text-blue-300 font-semibold' : done ? 'text-emerald-300' : 'text-slate-500'
                      }`}>
                        {STATUS_META[step].label}
                      </span>
                    </div>
                  );
                })}
              </div>
              {ticket.status === 'espera_refaccion' && (
                <p className="mt-2 text-center text-[11px] font-medium text-amber-300">
                  Pausado temporalmente en espera de refacción.
                </p>
              )}
            </div>
          )}

          {/* Info grid */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-1 text-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-400 mb-2">Cliente</p>
              <p className="font-semibold text-white">{ticket.customer_name}</p>
              <p className="text-slate-400 text-xs">{ticket.customer_company || 'Particular'}</p>
              <p className="text-slate-300 text-xs">Tel: {ticket.customer_phone || '—'}</p>
              <p className="text-slate-300 text-xs">Correo: {ticket.customer_email || '—'}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-1 text-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-400 mb-2">Equipo</p>
              <p className="font-semibold text-white">{ticket.device_type} • {ticket.brand} {ticket.model}</p>
              <p className="text-slate-300 text-xs">No. Serie: <span className="font-mono">{ticket.serial_number || 'N/A'}</span></p>
              <p className="text-slate-300 text-xs">Accesorios: {ticket.accessories || 'Ninguno'}</p>
              <p className="text-slate-300 text-xs">Técnico: {ticket.tech_name || 'Sin asignar'}</p>
            </div>
          </div>

          {/* Reported issue */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Falla reportada</p>
            <p className="text-sm text-slate-200 whitespace-pre-wrap">{ticket.issue_description}</p>
          </div>

          {/* Editable technical section */}
          {canEdit ? (
            <form onSubmit={handleSave} className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-400">
                  <Wrench className="w-4 h-4" />
                  Gestión Técnica y Costos
                </div>
                <button
                  type="button"
                  onClick={() => setEditEquip((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  {editEquip ? 'Ocultar datos del equipo' : 'Editar equipo / falla'}
                </button>
              </div>

              {editEquip && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Tipo de equipo</label>
                      <StyledSelect value={deviceType} onChange={(e) => setDeviceType(e.target.value)}>
                        {DEVICE_TYPES.map((dt) => <option key={dt} value={dt}>{dt}</option>)}
                      </StyledSelect>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Marca</label>
                      <input value={brand} onChange={(e) => setBrand(e.target.value)} required
                        className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-blue-500" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Modelo</label>
                      <input value={model} onChange={(e) => setModel(e.target.value)} required
                        className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-blue-500" />
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">No. Serie</label>
                      <input value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)}
                        className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3 text-sm font-mono text-white focus:outline-none focus:border-blue-500" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Accesorios recibidos</label>
                      <input value={accessories} onChange={(e) => setAccessories(e.target.value)}
                        className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-blue-500" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Falla reportada</label>
                    <textarea rows={2} value={issueDescription} onChange={(e) => setIssueDescription(e.target.value)} required
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Estado</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    {STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>{STATUS_META[s].label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Prioridad</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    {Object.entries(PRIORITY_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Técnico asignado</label>
                  <select
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Sin asignar</option>
                    {technicians.map((tech) => (
                      <option key={tech.id} value={tech.id}>{tech.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Diagnóstico técnico y trabajo realizado</label>
                <textarea
                  rows={3}
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="Describe hallazgos, pruebas realizadas y solución aplicada..."
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Mano de obra (MXN)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={laborCost}
                    onChange={(e) => setLaborCost(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Garantía (días)</label>
                  <input
                    type="number"
                    min="0"
                    value={warrantyDays}
                    onChange={(e) => setWarrantyDays(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 transition-colors cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 mb-1.5">Diagnóstico del técnico</p>
              <p className="text-sm text-slate-200 whitespace-pre-wrap">
                {ticket.diagnosis || 'El equipo aún se encuentra en revisión técnica.'}
              </p>
            </div>
          )}

          {/* Parts section */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                <Package className="w-4 h-4" />
                Refacciones utilizadas
              </div>
              <span className="text-sm font-bold text-white tabular-nums">
                Total: {formatMXN(ticket.total_cost)}
              </span>
            </div>

            {(ticket.parts || []).length > 0 ? (
              <div className="divide-y divide-slate-800 rounded-lg border border-slate-800 overflow-hidden">
                {ticket.parts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm bg-slate-900/50">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-200 truncate">{p.part_name}</p>
                      <p className="text-xs text-slate-400 font-mono">
                        {p.part_sku} • {p.quantity} × {formatMXN(p.unit_price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-semibold text-white tabular-nums">{formatMXN(p.subtotal)}</span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleRemovePart(p.id)}
                          aria-label={`Quitar ${p.part_name}`}
                          className="text-rose-400 hover:text-rose-300 p-1 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Sin refacciones asignadas a esta orden.</p>
            )}

            <div className="flex flex-wrap justify-end gap-4 text-xs text-slate-400 pt-1">
              <span>Mano de obra: <strong className="text-slate-200 tabular-nums">{formatMXN(ticket.labor_cost)}</strong></span>
              <span>Refacciones: <strong className="text-slate-200 tabular-nums">{formatMXN(ticket.parts_cost)}</strong></span>
              <span>Garantía: <strong className="text-slate-200">{ticket.warranty_days} días</strong></span>
            </div>

            {canEdit && (
              <form onSubmit={handleAddPart} className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                <select
                  value={partId}
                  onChange={(e) => setPartId(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Selecciona refacción del inventario...</option>
                  {inventoryParts.map((p) => (
                    <option key={p.id} value={p.id} disabled={p.stock <= 0}>
                      [{p.sku}] {p.name} — {formatMXN(p.unit_price)} (Stock: {p.stock})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  value={partQty}
                  onChange={(e) => setPartQty(e.target.value)}
                  className="w-20 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white text-center focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={!partId}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 border border-amber-500/40 text-amber-200 text-sm font-semibold px-3.5 py-2 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Agregar
                </button>
              </form>
            )}
          </div>

          {/* Comments timeline */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <MessageSquare className="w-4 h-4" />
              Seguimiento y notas ({(ticket.comments || []).length})
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {(ticket.comments || []).map((c) => (
                <div
                  key={c.id}
                  className={`rounded-xl border p-3 text-sm ${
                    c.is_internal
                      ? 'border-amber-500/30 bg-amber-500/10'
                      : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white text-xs">{c.author_name}</span>
                      {c.is_internal ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                          <Lock className="w-2.5 h-2.5" /> Nota interna
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-slate-400">{formatDate(c.created_at)}</span>
                  </div>
                  <p className="text-slate-200 text-xs sm:text-sm whitespace-pre-wrap">{c.message}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleComment} className="space-y-2 pt-2 border-t border-slate-800">
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Escribe una actualización o pregunta..."
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                {canEdit ? (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInternal}
                      onChange={(e) => setIsInternal(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-900 accent-amber-400 cursor-pointer"
                    />
                    Nota interna (oculta para el cliente)
                  </label>
                ) : <span />}
                <button
                  type="submit"
                  disabled={!comment.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Enviar comentario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmDelete}
        title="Eliminar orden de servicio"
        message={
          ticket
            ? `¿Eliminar permanentemente la orden ${ticket.folio}? Todas las refacciones usadas se devolverán automáticamente al inventario.`
            : ''
        }
        confirmLabel="Eliminar orden"
        onConfirm={handleDeleteTicketConfirmed}
        onCancel={() => setConfirmDelete(false)}
      />
    </Modal>
  );
}
