export const STATUS_META = {
  recibido: {
    label: 'Recibido',
    cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    bar: 'bg-slate-400'
  },
  diagnostico: {
    label: 'Diagnóstico',
    cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    bar: 'bg-sky-400'
  },
  en_reparacion: {
    label: 'En reparación',
    cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    bar: 'bg-indigo-400'
  },
  espera_refaccion: {
    label: 'Espera refacción',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    bar: 'bg-amber-400'
  },
  listo: {
    label: 'Listo',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    bar: 'bg-emerald-400'
  },
  entregado: {
    label: 'Entregado',
    cls: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    bar: 'bg-teal-400'
  },
  cancelado: {
    label: 'Cancelado',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    bar: 'bg-rose-400'
  }
};

export const STATUS_ORDER = [
  'recibido',
  'diagnostico',
  'en_reparacion',
  'espera_refaccion',
  'listo',
  'entregado',
  'cancelado'
];

export const PRIORITY_META = {
  baja: { label: 'Baja', cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' },
  media: { label: 'Media', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  alta: { label: 'Alta', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  urgente: { label: 'Urgente', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' }
};

export const ROLE_META = {
  admin: { label: 'Administrador', cls: 'bg-violet-500/15 text-violet-300 border-violet-500/30' },
  tecnico: { label: 'Técnico', cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' },
  cliente: { label: 'Cliente', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' }
};

export const DEVICE_TYPES = [
  'Laptop',
  'PC Escritorio',
  'All-in-One',
  'Red / Router',
  'Impresora',
  'Monitor',
  'Servidor',
  'Otro'
];

export function formatMXN(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2
  }).format(num);
}

export function formatDate(str) {
  if (!str) return '—';
  const normalized = String(str).replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return String(str);
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}
