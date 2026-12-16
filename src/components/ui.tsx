import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { renderMarkdown } from '../lib/markdown';
import { PencilLine, X } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

const VARIANTS: Record<Variant, string> = {
  primary: 'sk-press sk-hatch bg-indigo-600 text-white ring-1 hover:bg-indigo-700 disabled:bg-indigo-300 dark:disabled:bg-indigo-900',
  secondary: 'sk-press bg-white text-slate-800 ring-1 hover:bg-[#fff4c2] dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
  ghost: 'text-slate-600 underline decoration-dashed decoration-1 underline-offset-4 hover:bg-[var(--hl-soft)] dark:text-slate-300',
  danger: 'sk-press sk-hatch bg-red-600 text-white ring-1 hover:bg-red-700',
  success: 'sk-press sk-hatch bg-emerald-600 text-white ring-1 hover:bg-emerald-700',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'sm' ? 'min-h-9 px-3 text-sm' : size === 'lg' ? 'min-h-14 px-6 text-lg' : 'min-h-11 px-4';
  return (
    <button
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-xl text-[1.05em] disabled:cursor-not-allowed disabled:opacity-60 ${sz} ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl bg-white p-5 ring-1 dark:bg-slate-900 ${className}`}>
      {children}
    </div>
  );
}

export function Markdown({ src, inline = false, className = '' }: { src: string; inline?: boolean; className?: string }) {
  const Tag = inline ? 'span' : 'div';
  return <Tag className={`md ${className}`} dangerouslySetInnerHTML={{ __html: renderMarkdown(src, inline) }} />;
}

export function ProgressBar({ value, max, className = '', color = 'bg-indigo-600' }: { value: number; max: number; className?: string; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`h-3.5 overflow-hidden rounded-lg border-2 bg-white dark:bg-slate-900 ${className}`}>
      <div className={`sk-hatch h-full rounded-md ${color} transition-all`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`sk-tape animate-pop max-h-[92vh] w-full overflow-y-auto rounded-3xl bg-white p-6 ring-1 dark:bg-slate-900 ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-xl">{title}</h2>
          <button onClick={onClose} className="sk-press grid size-9 shrink-0 place-items-center rounded-lg text-2xl ring-1 hover:bg-[#ffd6d6] dark:hover:bg-red-950" aria-label="Đóng">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const inputCls =
  'w-full rounded-lg border-2 bg-white px-3 py-2.5 text-[1.05em] outline-none focus:bg-[#fffbe6] focus:shadow-[3px_3px_0_0_var(--sk-shadow)] dark:bg-slate-900 dark:focus:bg-slate-800';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-slate-700 dark:text-slate-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2">
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-slate-500">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-xl ring-1 transition ${checked ? 'sk-hatch bg-indigo-600' : 'bg-white dark:bg-slate-800'}`}
      >
        <span className={`absolute top-1 size-6 rounded-lg border-2 bg-white transition-all dark:bg-slate-200 ${checked ? 'left-7' : 'left-1'}`} />
      </button>
    </label>
  );
}

/** Chọn nhiều bộ đề */
export function DeckPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const all = value.length === 0;
  return (
    <div className="flex flex-wrap gap-2">
      <Chip active={all} onClick={() => onChange([])}>
        Tất cả bộ đề
      </Chip>
      {decks.map((d) => {
        const on = value.includes(d.id!);
        return (
          <Chip key={d.id} active={on} color={d.color} onClick={() => onChange(on ? value.filter((x) => x !== d.id) : [...value, d.id!])}>
            {d.name}
          </Chip>
        );
      })}
    </div>
  );
}

export function Chip({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`sk-press inline-flex min-h-9 items-center gap-2 rounded-xl px-3 py-1 text-left ring-1 ${
        active ? 'sk-hatch bg-indigo-600 text-white' : 'bg-white text-slate-700 hover:bg-[#fff4c2] dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
      }`}
    >
      {color && <span className="size-3 rounded-full border-2 border-current" style={{ background: color }} />}
      {children}
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border-2 border-dashed p-8 text-center text-slate-600 dark:text-slate-300"><PencilLine className="mr-1" /> {children}</div>;
}

export function Stat({ label, value, accent }: { label: string; value: ReactNode; accent?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 odd:rotate-[-0.6deg] even:rotate-[0.5deg] dark:bg-slate-900">
      <div className={`text-3xl font-bold tabular-nums ${accent ?? ''}`}>{value}</div>
      <div className="text-slate-500">{label}</div>
    </div>
  );
}
