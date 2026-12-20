import { STATUS_META, PRIORITY_META, ROLE_META } from '../utils/format';

export function StatusBadge({ status }) {
  const m = STATUS_META[status] || { label: status, cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap ${m.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${m.bar || 'bg-slate-400'}`} />
      {m.label}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const m = PRIORITY_META[priority] || { label: priority, cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap ${m.cls}`}>
      {m.label}
    </span>
  );
}

export function RoleBadge({ role }) {
  const m = ROLE_META[role] || { label: role, cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap ${m.cls}`}>
      {m.label}
    </span>
  );
}
