import { useEffect, useState } from 'react';
import { Plus, Search, FileSpreadsheet, AlertTriangle, Minus, Edit3, Trash2, Check, Loader2, Package, DollarSign } from 'lucide-react';
import { api } from '../api';
import { formatMXN } from '../utils/format';
import { exportInventoryXlsx } from '../utils/export';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';

const EMPTY_FORM = {
  sku: '',
  name: '',
  category: 'Almacenamiento',
  brand: '',
  stock: 0,
  min_stock: 3,
  unit_cost: 0,
  unit_price: 0,
  location: 'Estante A'
};

export default function InventoryView({ user }) {
  const [parts, setParts] = useState([]);
  const [q, setQ] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [notice, setNotice] = useState('');

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2800);
  }

  async function load() {
    setError('');
    try {
      const res = await api.listInventory({ q: q.trim(), low: lowOnly ? '1' : '' });
      setParts(res.parts || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [q, lowOnly]);

  function openNew() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      category: p.category,
      brand: p.brand,
      stock: p.stock,
      min_stock: p.min_stock,
      unit_cost: p.unit_cost,
      unit_price: p.unit_price,
      location: p.location
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await api.updatePart(editing.id, form);
        flash(`Refacción "${form.sku.toUpperCase()}" actualizada.`);
      } else {
        await api.createPart(form);
        flash('Refacción agregada al inventario.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function adjustStock(id, delta) {
    setError('');
    try {
      await api.updatePart(id, { stock_delta: delta });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteConfirmed() {
    if (!confirmDelete) return;
    setError('');
    try {
      await api.deletePart(confirmDelete.id);
      flash(`Refacción "${confirmDelete.sku}" eliminada.`);
      setConfirmDelete(null);
      await load();
    } catch (err) {
      setError(err.message);
      setConfirmDelete(null);
    }
  }

  const totalUnits = parts.reduce((acc, p) => acc + Number(p.stock || 0), 0);
  const totalCostVal = parts.reduce((acc, p) => acc + Number(p.stock || 0) * Number(p.unit_cost || 0), 0);
  const totalSaleVal = parts.reduce((acc, p) => acc + Number(p.stock || 0) * Number(p.unit_price || 0), 0);
  const lowCount = parts.filter((p) => p.stock <= p.min_stock).length;

  async function handleExport() {
    setExporting(true);
    setError('');
    try {
      await exportInventoryXlsx(parts);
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
          <h2 className="text-2xl font-bold text-white tracking-tight">Inventario de Refacciones</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            El stock se descuenta automáticamente cuando agregas una refacción a una orden.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting || parts.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-50 text-emerald-200 text-sm font-semibold px-3.5 py-2.5 cursor-pointer whitespace-nowrap"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            {exporting ? 'Generando...' : 'Exportar Excel (.xlsx)'}
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nueva refacción
          </button>
        </div>
      </div>

      {/* Inventory KPI summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-cyan-400" /> Unidades / SKUs
          </p>
          <p className="text-lg font-extrabold text-white mt-1 tabular-nums">{totalUnits} <span className="text-xs font-medium text-slate-400">({parts.length} SKUs)</span></p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <DollarSign className="w-3.5 h-3.5 text-slate-400" /> Valor en costo
          </p>
          <p className="text-lg font-extrabold text-white mt-1 tabular-nums">{formatMXN(totalCostVal)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> Valor en venta
          </p>
          <p className="text-lg font-extrabold text-emerald-300 mt-1 tabular-nums">{formatMXN(totalSaleVal)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> Stock bajo / agotado
          </p>
          <p className={`text-lg font-extrabold mt-1 tabular-nums ${lowCount > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>{lowCount}</p>
        </div>
      </div>

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por SKU, nombre, marca o ubicación..."
            className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={lowOnly}
          onClick={() => setLowOnly((v) => !v)}
          className={`h-10 inline-flex items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            lowOnly
              ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
              : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-amber-500/40 hover:text-amber-200'
          }`}
        >
          <span className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
            lowOnly ? 'bg-amber-400 border-amber-400 text-slate-950' : 'border-slate-600 bg-slate-900'
          }`}>
            {lowOnly && <Check className="w-3 h-3 stroke-[3]" />}
          </span>
          <AlertTriangle className="w-3.5 h-3.5" />
          Solo stock bajo
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 overflow-hidden">
        <div tabIndex={0} role="region" aria-label="Tabla de inventario" className="td-table-wrapper">
          <table className="td-table text-left text-sm">
            <thead className="bg-slate-950/90 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2.5 font-semibold">SKU</th>
                <th className="px-3 py-2.5 font-semibold">Descripción</th>
                <th className="px-3 py-2.5 font-semibold">Categoría</th>
                <th className="px-3 py-2.5 font-semibold text-center">Stock</th>
                <th className="px-3 py-2.5 font-semibold text-right">Costo</th>
                <th className="px-3 py-2.5 font-semibold text-right">Venta</th>
                <th className="px-3 py-2.5 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {parts.map((p) => {
                const isLow = p.stock <= p.min_stock;
                return (
                  <tr key={p.id} className="hover:bg-slate-800/35 transition-colors">
                    <th className="px-3 py-2.5 font-mono font-bold text-xs text-cyan-400 whitespace-nowrap bg-slate-900/95">
                      <div>{p.sku}</div>
                      <div className="font-sans font-normal text-[10px] text-slate-500 mt-0.5">{p.location}</div>
                    </th>
                    <td data-label="Descripción" className="px-3 py-2.5 text-xs min-w-[190px]">
                      <div className="font-medium text-white leading-snug">{p.name}</div>
                      {p.brand && <div className="text-[11px] text-slate-400">{p.brand}</div>}
                    </td>
                    <td data-label="Categoría" className="px-3 py-2.5 text-xs text-slate-300 whitespace-nowrap">{p.category}</td>
                    <td data-label="Stock" className="px-3 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => adjustStock(p.id, -1)}
                          aria-label="Restar 1"
                          disabled={p.stock <= 0}
                          className="rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40 p-1 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className={`min-w-[48px] text-center rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                          p.stock === 0
                            ? 'bg-rose-500/20 text-rose-300'
                            : isLow
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                        }`}>
                          {p.stock} / {p.min_stock}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustStock(p.id, 1)}
                          aria-label="Sumar 1"
                          className="rounded-md bg-slate-800 hover:bg-slate-700 p-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td data-label="Costo" className="px-3 py-2.5 text-right text-xs text-slate-400 tabular-nums whitespace-nowrap">
                      {formatMXN(p.unit_cost)}
                    </td>
                    <td data-label="Venta" className="px-3 py-2.5 text-right text-xs font-semibold text-white tabular-nums whitespace-nowrap">
                      {formatMXN(p.unit_price)}
                    </td>
                    <td data-label="Acciones" className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          title="Editar"
                          className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {user.role === 'admin' && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(p)}
                            title="Eliminar"
                            className="rounded-lg p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {parts.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">Sin refacciones registradas.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar ${editing.sku}` : 'Nueva refacción'}
        maxWidth="580px"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">SKU *</label>
              <input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="SSD-NVME-1TB"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Categoría</label>
              <input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Nombre / Descripción *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Marca</label>
              <input
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Ubicación</label>
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Stock</label>
              <input
                type="number" min="0"
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Mínimo</label>
              <input
                type="number" min="0"
                value={form.min_stock}
                onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Costo (MXN)</label>
              <input
                type="number" min="0" step="0.01"
                value={form.unit_cost}
                onChange={(e) => setForm({ ...form, unit_cost: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Venta (MXN)</label>
              <input
                type="number" min="0" step="0.01"
                value={form.unit_price}
                onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              Guardar
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Eliminar refacción"
        message={confirmDelete ? `¿Seguro que deseas eliminar "${confirmDelete.name}" (${confirmDelete.sku}) del inventario?` : ''}
        confirmLabel="Eliminar"
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
