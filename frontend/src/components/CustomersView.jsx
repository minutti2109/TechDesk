import { useEffect, useState } from 'react';
import { Plus, Search, Edit3, Trash2, Building2, Phone, Mail, ArrowRight } from 'lucide-react';
import { api } from '../api';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';

const EMPTY = { name: '', email: '', phone: '', company: '', address: '' };

export default function CustomersView({ user, onViewCustomerOrders }) {
  const [customers, setCustomers] = useState([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [form, setForm] = useState(EMPTY);

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2800);
  }

  async function load() {
    setError('');
    try {
      const res = await api.listCustomers(q.trim());
      setCustomers(res.customers || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [q]);

  function openNew() {
    setEditing(null);
    setForm(EMPTY);
    setModalOpen(true);
  }

  function openEdit(c) {
    setEditing(c);
    setForm({
      name: c.name || '',
      email: c.email || '',
      phone: c.phone || '',
      company: c.company || '',
      address: c.address || ''
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await api.updateCustomer(editing.id, form);
        flash(`Cliente "${form.name}" actualizado.`);
      } else {
        await api.createCustomer(form);
        flash('Cliente registrado correctamente.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteConfirmed() {
    if (!confirmDelete) return;
    setError('');
    try {
      await api.deleteCustomer(confirmDelete.id);
      flash(`Cliente "${confirmDelete.name}" eliminado.`);
      setConfirmDelete(null);
      await load();
    } catch (err) {
      setError(err.message);
      setConfirmDelete(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Clientes</h2>
          <p className="text-sm text-slate-400 mt-0.5">{customers.length} cliente(s) registrado(s)</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nuevo cliente
        </button>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre, correo, teléfono o empresa..."
            className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {customers.map((c) => (
          <div key={c.id} className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-white">{c.name}</h3>
                  {c.company && (
                    <p className="text-xs text-blue-300 inline-flex items-center gap-1 mt-0.5">
                      <Building2 className="w-3 h-3" /> {c.company}
                    </p>
                  )}
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    title="Editar"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {user.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(c)}
                      title="Eliminar"
                      className="rounded-lg p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1 text-xs text-slate-300 pt-1">
                <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-slate-500" /> {c.phone || '—'}</p>
                <p className="flex items-center gap-2 truncate"><Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" /> {c.email || '—'}</p>
                {c.address && <p className="text-slate-400 pt-0.5">{c.address}</p>}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Órdenes: <strong className="text-white">{c.tickets_count}</strong></span>
                <span className="rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 px-2 py-0.5 font-semibold">
                  {c.active_tickets} activa(s)
                </span>
              </div>
              {c.tickets_count > 0 && onViewCustomerOrders && (
                <button
                  type="button"
                  onClick={() => onViewCustomerOrders(c.name)}
                  className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Ver órdenes <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar cliente' : 'Nuevo cliente'}
        maxWidth="520px"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Nombre completo *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Teléfono</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Correo</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Empresa / Negocio</label>
            <input
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Dirección</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            />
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
        title="Eliminar cliente"
        message={confirmDelete ? `¿Seguro que deseas eliminar al cliente "${confirmDelete.name}"?` : ''}
        confirmLabel="Eliminar"
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
