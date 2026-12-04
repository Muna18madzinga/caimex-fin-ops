import clsx from 'clsx';
import { useEffect, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { ArrowDownRight, ArrowUpRight, Database } from 'lucide-react';

export function Panel({ children, className, as: Tag = 'section' }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' }) {
  return <Tag className={clsx('glass rounded-2xl', className)}>{children}</Tag>;
}

export function PanelHeader({ title, subtitle, right, className }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <header className={clsx('flex items-start justify-between gap-4 px-5 pt-4 pb-3', className)}>
      <div className="min-w-0">
        <h2 className="text-[14.5px] font-semibold text-fg">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[12.5px] text-muted">{subtitle}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </header>
  );
}

export function Delta({ value, goodWhen = 'down', className }: { value: number | null; goodWhen?: 'up' | 'down'; className?: string }) {
  if (value === null || !Number.isFinite(value)) return <span className={clsx('text-dim', className)}>no prior period</span>;
  const up = value >= 0;
  const good = goodWhen === 'up' ? up : !up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={clsx('num inline-flex items-center gap-0.5 font-medium', good ? 'text-emerald' : 'text-rose', className)}>
      <Icon size={14} strokeWidth={2.2} aria-hidden />
      {Math.abs(value * 100).toFixed(1)}%
    </span>
  );
}

export function Kpi({
  label, value, foot, accent, icon,
}: { label: string; value: ReactNode; foot?: ReactNode; accent?: 'cyan' | 'emerald' | 'amber' | 'rose' | 'electric'; icon?: ReactNode }) {
  return (
    <Panel as="div" className="relative overflow-hidden px-5 py-4">
      {accent && (
        <span
          aria-hidden
          className={clsx('absolute inset-x-0 top-0 h-px', {
            'bg-cyan/70': accent === 'cyan',
            'bg-emerald/70': accent === 'emerald',
            'bg-amber/70': accent === 'amber',
            'bg-rose/70': accent === 'rose',
            'bg-electric/70': accent === 'electric',
          })}
        />
      )}
      <div className="flex items-center justify-between text-[12.5px] text-muted">
        <span>{label}</span>
        {icon && <span className="text-dim">{icon}</span>}
      </div>
      <div className="num mt-2 text-[27px] leading-none font-semibold tracking-[-0.01em] text-fg" style={{ fontStretch: '92%' }}>
        {value}
      </div>
      {foot && <div className="mt-2.5 text-[12.5px] text-muted">{foot}</div>}
    </Panel>
  );
}

type Tone = 'neutral' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet' | 'electric';

export function Chip({ tone = 'neutral', children, icon, className }: { tone?: Tone; children: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full border px-2 py-[2px] text-[11.5px] font-medium whitespace-nowrap',
        {
          'border-line-strong bg-white/[0.03] text-muted': tone === 'neutral',
          'border-cyan/30 bg-cyan/10 text-cyan': tone === 'cyan',
          'border-emerald/30 bg-emerald/10 text-emerald': tone === 'emerald',
          'border-amber/30 bg-amber/10 text-amber': tone === 'amber',
          'border-rose/35 bg-rose/10 text-rose': tone === 'rose',
          'border-violet/35 bg-violet/10 text-[#b9a5ff]': tone === 'violet',
          'border-electric/35 bg-electric/10 text-[#8eaaff]': tone === 'electric',
        },
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export function DemoTag({ className }: { className?: string }) {
  return (
    <Chip tone="neutral" className={className} icon={<Database size={11} aria-hidden />}>
      Demo data
    </Chip>
  );
}

export function Button({
  variant = 'secondary', size = 'md', className, children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      {...rest}
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
        size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-9 px-3.5 text-[13px]',
        {
          'brand-gradient text-white shadow-[0_6px_20px_-8px_rgb(76_125_255/0.8)] hover:brightness-110': variant === 'primary',
          'border border-line-strong bg-white/[0.04] text-fg hover:bg-white/[0.08]': variant === 'secondary',
          'text-muted hover:bg-white/[0.05] hover:text-fg': variant === 'ghost',
          'border border-rose/40 bg-rose/10 text-rose hover:bg-rose/20': variant === 'danger',
          'border border-emerald/40 bg-emerald/15 text-emerald hover:bg-emerald/25': variant === 'success',
        },
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value, options, onChange, label, size = 'md',
}: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-ink-900/70 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={clsx(
            'rounded-md font-medium transition-colors',
            size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[12.5px]',
            value === o.id ? 'bg-electric/20 text-fg shadow-[inset_0_0_0_1px_rgb(76_125_255/0.45)]' : 'text-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Select({
  value, onChange, options, label, className,
}: { value: string; onChange: (v: string) => void; options: { id: string; label: string }[]; label: string; className?: string }) {
  return (
    <label className={clsx('relative inline-flex items-center', className)}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 appearance-none rounded-lg border border-line bg-ink-900/80 pr-7 pl-2.5 text-[12.5px] text-fg outline-none hover:border-line-strong"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      <svg aria-hidden viewBox="0 0 12 12" className="pointer-events-none absolute right-2 h-3 w-3 text-dim">
        <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </label>
  );
}

export function Meter({ value, tone, className }: { value: number; tone?: 'auto' | 'electric' | 'emerald'; className?: string }) {
  const v = Math.max(0, value);
  const t = tone ?? 'auto';
  const color =
    t === 'emerald' ? 'bg-emerald' : t === 'electric' ? 'bg-electric' : v > 1 ? 'bg-rose' : v > 0.85 ? 'bg-amber' : 'bg-cyan';
  return (
    <div className={clsx('relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]', className)} role="meter" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={clsx('h-full rounded-full', color)} style={{ width: `${Math.min(100, v * 100)}%` }} />
    </div>
  );
}

export function LegendDot({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
      {dashed ? (
        <svg width="14" height="4" aria-hidden>
          <line x1="0" y1="2" x2="14" y2="2" stroke={color} strokeWidth="2" strokeDasharray="3 2" />
        </svg>
      ) : (
        <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden />
      )}
      {label}
    </span>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-[12.5px] font-medium text-muted">{children}</h3>;
}

export function Drawer({ open, onClose, title, subtitle, children, width = 560 }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
      <button type="button" aria-label="Close panel" className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="absolute top-0 right-0 flex h-full max-w-full flex-col border-l border-line-strong bg-ink-900/97 shadow-2xl backdrop-blur-xl step-in" style={{ width }}>
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold">{title}</h2>
            {subtitle && <div className="mt-1 text-[12.5px] text-muted">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-muted hover:text-fg" aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </aside>
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-white/[0.02] px-3.5 py-3">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="num mt-1 text-[17px] font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-[11.5px] text-dim">{sub}</div>}
    </div>
  );
}
