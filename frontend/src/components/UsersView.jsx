import { useEffect, useState } from 'react';
import { Plus, Power, Edit3, Trash2, Search, ShieldAlert } from 'lucide-react';
import { api } from '../api';
import { RoleBadge } from './StatusBadge';
import StyledSelect from './StyledSelect';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';

const EMPTY_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'tecnico',
  phone: '',
  active: true
};

export default function UsersView({ currentUser, onCurrentUserUpdated }) {
  const [users, setUsers] = useState([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  async function load() {
    setError('');
    try {
      const res = await api.listUsers();
      setUsers(res.users || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  }

  function openNew() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError('');
    setOpen(true);
  }

  function openEdit(u) {
    setEditing(u);
    setForm({
      name: u.name || '',
      email: u.email || '',
      password: '',
      role: u.role || 'tecnico',
      phone: u.phone || '',
      active: Boolean(u.active)
    });
    setError('');
    setOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editing) {
        const payload = {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          role: form.role,
          active: form.active
        };
        if (form.password.trim()) payload.password = form.password.trim();
        const res = await api.updateUser(editing.id, payload);
        if (editing.id === currentUser.id && onCurrentUserUpdated) {
          onCurrentUserUpdated(res.user);
        }
        flash(`Usuario "${res.user.name}" actualizado.`);
      } else {
        await api.createUser({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          phone: form.phone.trim()
        });
        flash('Usuario creado correctamente.');
      }
      setOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(u) {
    setError('');
    try {
      await api.updateUser(u.id, { active: !u.active });
      flash(`Usuario ${!u.active ? 'activado' : 'desactivado'}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteConfirmed() {
    if (!confirmDelete) return;
    setError('');
    try {
      await api.deleteUser(confirmDelete.id);
      flash(`Usuario "${confirmDelete.name}" eliminado.`);
      setConfirmDelete(null);
      await load();
    } catch (err) {
      setError(err.message);
      setConfirmDelete(null);
    }
  }

  const filtered = users.filter((u) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return [u.name, u.email, u.role, u.phone].some((v) => String(v || '').toLowerCase().includes(s));
  });

  const isEditingSelf = editing && editing.id === currentUser.id;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Usuarios y Roles</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Edita perfiles, cambia roles, restablece contraseñas o activa/desactiva cuentas.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2.5 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nuevo usuario
        </button>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre, correo, rol o teléfono..."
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

      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 overflow-hidden">
        <div tabIndex={0} role="region" aria-label="Lista de usuarios" className="td-table-wrapper">
          <table className="td-table text-left text-xs">
            <thead className="bg-slate-950/90 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">Nombre</th>
                <th className="px-3.5 py-2.5 font-semibold">Correo</th>
                <th className="px-3.5 py-2.5 font-semibold">Rol</th>
                <th className="px-3.5 py-2.5 font-semibold">Teléfono</th>
                <th className="px-3.5 py-2.5 font-semibold text-center">Activas</th>
                <th className="px-3.5 py-2.5 font-semibold">Estado</th>
                <th className="px-3.5 py-2.5 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((u) => {
                const isSelf = u.id === currentUser.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-800/35 transition-colors">
                    <th className="px-3.5 py-2.5 font-semibold text-white whitespace-nowrap bg-slate-900/95">
                      <div className="flex items-center gap-2">
                        <span>{u.name}</span>
                        {isSelf && (
                          <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300">
                            Tú
                          </span>
                        )}
                      </div>
                    </th>
                    <td data-label="Correo" className="px-3.5 py-2.5 text-slate-300 whitespace-nowrap">{u.email}</td>
                    <td data-label="Rol" className="px-3.5 py-2.5"><RoleBadge role={u.role} /></td>
                    <td data-label="Teléfono" className="px-3.5 py-2.5 text-slate-400 whitespace-nowrap">{u.phone || '—'}</td>
                    <td data-label="Activas" className="px-3.5 py-2.5 text-center tabular-nums text-slate-300">{u.active_tickets}</td>
                    <td data-label="Estado" className="px-3.5 py-2.5">
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                        u.active ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-slate-700/60 text-slate-400 border border-slate-600/40'
                      }`}>
                        {u.active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td data-label="Acciones" className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          title="Editar usuario y rol"
                          aria-label={`Editar ${u.name}`}
                          className="rounded-lg p-1.5 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleActive(u)}
                              title={u.active ? 'Desactivar cuenta' : 'Activar cuenta'}
                              aria-label={u.active ? `Desactivar ${u.name}` : `Activar ${u.name}`}
                              className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                                u.active
                                  ? 'text-amber-300 hover:bg-amber-500/15'
                                  : 'text-emerald-300 hover:bg-emerald-500/15'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(u)}
                              title="Eliminar usuario"
                              aria-label={`Eliminar ${u.name}`}
                              className="rounded-lg p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No se encontraron usuarios con ese criterio.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit User Modal */}
      <Modal
        open={open}
        onClose={() => { setOpen(false); setError(''); }}
        title={editing ? `Editar usuario: ${editing.name}` : 'Crear nuevo usuario'}
        maxWidth="520px"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Nombre completo *</label>
            <input
              required
              autoFocus
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Correo electrónico *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Teléfono</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="222-000-0000"
                className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {editing ? 'Nueva contraseña (opcional)' : 'Contraseña *'}
              </label>
              <input
                type="password"
                required={!editing}
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={editing ? 'Dejar vacío para no cambiar' : 'Mín. 6 caracteres'}
                className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Rol</label>
              <StyledSelect
                disabled={isEditingSelf}
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <option value="tecnico">Técnico</option>
                <option value="admin">Administrador</option>
                <option value="cliente">Cliente</option>
              </StyledSelect>
            </div>
          </div>

          {editing && !isEditingSelf && (
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs font-medium text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
              />
              Cuenta activa (permitir inicio de sesión)
            </label>
          )}

          {isEditingSelf && (
            <div className="flex items-start gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs text-blue-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" />
              Por seguridad no puedes cambiar tu propio rol ni desactivar tu sesión actual.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 px-5 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Crear usuario'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Eliminar usuario"
        message={
          confirmDelete
            ? `¿Seguro que deseas eliminar la cuenta de "${confirmDelete.name}" (${confirmDelete.email})? Las órdenes históricas asociadas se conservarán sin asignar.`
            : ''
        }
        confirmLabel="Eliminar"
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
