import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  LayoutDashboard, ChartColumn, Bot, ScanSearch, Sparkles, TrendingUp, Scale, Bell, X, ShieldCheck,
  CircleAlert, TriangleAlert, Info, CircleCheck, FileText, RotateCcw, Menu, Settings2,
} from 'lucide-react';
import { useStore, CURRENT_USER } from '../state/store';
import { STATIC_DEMO } from '../state/api';
import { agentActivity, CAIMEX_AGENTS, type Severity } from '../core/agents';
import { detectOpportunities } from '../core/optimisation';
import { MODELS, PROVIDERS, RATE_CARD_RETRIEVED } from '../core/data/rateCard';
import { ORG } from '../core/data/catalog';
import { CURRENT_MONTH } from '../core/analytics';
import { fullDayLabel } from '../core/time';
import { Chip } from './ui';

const NAV = [
  { group: 'Monitor', items: [
    { to: '/', label: 'Executive overview', icon: LayoutDashboard },
    { to: '/usage', label: 'Usage analytics', icon: ChartColumn },
    { to: '/agents', label: 'Agent intelligence', icon: Bot },
  ] },
  { group: 'Act', items: [
    { to: '/investigation', label: 'Cost investigation', icon: ScanSearch },
    { to: '/optimisation', label: 'Optimisation centre', icon: Sparkles },
  ] },
  { group: 'Plan', items: [
    { to: '/forecast', label: 'Forecast & budgets', icon: TrendingUp },
    { to: '/roi', label: 'AI return on investment', icon: Scale },
  ] },
  { group: 'Workspace', items: [
    { to: '/reports', label: 'Reports & audit', icon: FileText },
    { to: '/settings', label: 'Settings & integrations', icon: Settings2 },
  ] },
];

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4C7DFF" />
            <stop offset="1" stopColor="#9A6BFF" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8" fill="#0E1636" stroke="rgb(148 163 233 / 0.25)" />
        <path d="M7.5 21.5 12.8 11l4.3 7.4 2.9-4.4 4.5 7.5" fill="none" stroke="url(#lg)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="24.5" cy="21.5" r="2.1" fill="#34D399" />
      </svg>
      <div className="leading-tight">
        <div className="text-[15px] font-semibold tracking-[0.02em] text-fg" style={{ fontStretch: '88%' }}>CAIMEX</div>
        <div className="text-[11.5px] text-muted">AI FinOps</div>
      </div>
    </div>
  );
}

const sevIcon: Record<Severity, ReactNode> = {
  critical: <CircleAlert size={15} className="text-rose" aria-hidden />,
  warning: <TriangleAlert size={15} className="text-amber" aria-hidden />,
  info: <Info size={15} className="text-electric" aria-hidden />,
  success: <CircleCheck size={15} className="text-emerald" aria-hidden />,
};

function useNotifications() {
  const { opp, events, readIds } = useStore();
  return useMemo(() => {
    const items: { id: string; at: string; title: string; detail: string; severity: Severity; link?: string; source: string }[] = [];
    for (const e of events.slice(0, 6)) {
      items.push({ id: e.id, at: e.at, title: e.title, detail: e.detail, severity: e.kind === 'rejection' ? 'warning' : 'success', source: e.actor });
    }
    const pending = detectOpportunities().filter((o) => opp[o.id]?.status === 'proposed');
    if (pending.length) {
      items.push({
        id: `pending-${pending.length}`, at: '2026-12-01T08:00:00Z', severity: 'warning', link: '/optimisation', source: 'Budget Governance Agent',
        title: `${pending.length} optimisations awaiting approval`, detail: pending.map((p) => p.id).join(', '),
      });
    }
    for (const a of agentActivity().filter((x) => x.at.slice(0, 7) >= CURRENT_MONTH && (x.severity === 'critical' || x.severity === 'warning')).slice(0, 8)) {
      items.push({ id: a.id, at: a.at, title: a.title, detail: a.detail, severity: a.severity, link: a.link, source: CAIMEX_AGENTS.find((c) => c.id === a.agentId)!.name });
    }
    return items.map((i) => ({ ...i, unread: !readIds.includes(i.id) }));
  }, [opp, events, readIds]);
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const items = useNotifications();
  const markRead = useStore((s) => s.markRead);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const unread = items.filter((i) => i.unread).length;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label={`Notifications, ${unread} unread`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="relative grid h-9 w-9 place-items-center rounded-lg border border-line bg-white/[0.03] text-muted hover:text-fg"
      >
        <Bell size={17} aria-hidden />
        {unread > 0 && (
          <span className="num absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose px-1 text-[10.5px] font-semibold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 z-40 mt-2 w-[400px] overflow-hidden rounded-2xl border border-line-strong bg-ink-900/98 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[13.5px] font-semibold">Notifications</span>
            <button type="button" className="text-[12px] text-muted hover:text-fg" onClick={() => markRead(items.map((i) => i.id))}>
              Mark all as read
            </button>
          </div>
          <ul className="max-h-[440px] overflow-y-auto">
            {items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => {
                    markRead([i.id]);
                    if (i.link) navigate(i.link);
                    setOpen(false);
                  }}
                  className={clsx('flex w-full gap-3 border-b border-line/60 px-4 py-3 text-left hover:bg-white/[0.03]', i.unread && 'bg-electric/[0.04]')}
                >
                  <span className="mt-0.5">{sevIcon[i.severity]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-fg">{i.title}</span>
                    <span className="mt-0.5 block text-[12px] text-muted">{i.detail}</span>
                    <span className="mt-1 block text-[11.5px] text-dim">{i.source}</span>
                  </span>
                  {i.unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-cyan" aria-label="Unread" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function RateCardDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Rate card and data sources" onClick={onClose}>
      <div className="glass w-full max-w-[760px] rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-line px-6 py-4">
          <div>
            <h2 className="text-[16px] font-semibold">Rate card and data sources</h2>
            <p className="mt-1 text-[12.5px] text-muted">
              List prices per 1M tokens, standard tier, retrieved {fullDayLabel(RATE_CARD_RETRIEVED)} from each provider’s pricing page. All costs are tokens × these rates.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted hover:text-fg">
            <X size={18} />
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto px-6 py-4">
          <table className="w-full text-[12.5px]">
            <thead className="text-left text-dim">
              <tr>
                <th className="pb-2 font-medium">Model</th>
                <th className="pb-2 font-medium">Provider</th>
                <th className="pb-2 text-right font-medium">Input</th>
                <th className="pb-2 text-right font-medium">Cached input</th>
                <th className="pb-2 text-right font-medium">Output</th>
              </tr>
            </thead>
            <tbody className="num">
              {MODELS.map((m) => (
                <tr key={m.id} className="border-t border-line/70">
                  <td className="py-2 text-fg">
                    {m.name}
                    {m.note && <span className="ml-2 text-[11.5px] text-dim">{m.note}</span>}
                  </td>
                  <td className="py-2 text-muted">{PROVIDERS.find((p) => p.id === m.provider)!.name}</td>
                  <td className="py-2 text-right">${m.inputPerM.toFixed(2)}</td>
                  <td className="py-2 text-right">{m.cachedInputPerM === null ? <span className="text-dim">not listed</span> : `$${m.cachedInputPerM.toFixed(3)}`}</td>
                  <td className="py-2 text-right">${m.outputPerM.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 space-y-2 text-[12.5px] text-muted">
            <p>Sources: {PROVIDERS.map((p, i) => (
              <span key={p.id}>
                <a className="text-[#8eaaff] underline-offset-2 hover:underline" href={p.pricingUrl} target="_blank" rel="noreferrer">{p.name}</a>
                {i < PROVIDERS.length - 1 ? ', ' : ''}
              </span>
            ))}.</p>
            <p>Usage, budgets, evaluation scores and labour benchmarks for {ORG.name} are seeded demonstration data, generated deterministically so every screen reconciles to the same records.</p>
            <p>Reasoning tokens are billed at the output rate. Where a cached-input price is not listed, cached tokens are priced at the input rate.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Shell() {
  const [rateOpen, setRateOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const reset = useStore((s) => s.reset);
  const serviceError = useStore((s) => s.serviceError);
  const dismissError = useStore((s) => s.setServiceError);
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="min-h-screen lg:pl-[236px]">
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-40 flex w-[236px] flex-col border-r border-line bg-ink-900/92 backdrop-blur-xl transition-transform lg:translate-x-0',
          navOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="px-5 pt-5 pb-6">
          <Logo />
        </div>
        <nav className="flex-1 space-y-5 px-3" aria-label="Main">
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="px-2.5 pb-1.5 text-[11.5px] font-medium text-dim">{g.group}</div>
              <ul className="space-y-0.5">
                {g.items.map((it) => (
                  <li key={it.to}>
                    <NavLink
                      to={it.to}
                      end={it.to === '/'}
                      onClick={() => setNavOpen(false)}
                      className={({ isActive }) =>
                        clsx(
                          'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                          isActive ? 'bg-electric/[0.13] text-fg' : 'text-muted hover:bg-white/[0.04] hover:text-fg',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span className="brand-gradient absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full" aria-hidden />}
                          <it.icon size={16.5} strokeWidth={1.9} className={isActive ? 'text-[#8eaaff]' : 'text-dim group-hover:text-muted'} aria-hidden />
                          {it.label}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="space-y-2 border-t border-line px-4 py-4 text-[12px]">
          <button type="button" onClick={() => setRateOpen(true)} className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-muted hover:text-fg">
            <FileText size={14} aria-hidden /> Rate card and sources
          </button>
          {STATIC_DEMO && <button type="button" onClick={reset} className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-muted hover:text-fg">
            <RotateCcw size={14} aria-hidden /> Reset demo state
          </button>}
          <div className="flex items-center gap-2 px-1 pt-1 text-dim">
            <ShieldCheck size={14} className="text-emerald/80" aria-hidden /> Approval required for changes
          </div>
        </div>
      </aside>
      {navOpen && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setNavOpen(false)} />}

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 flex h-[60px] items-center justify-between gap-4 border-b border-line bg-ink-950/75 px-4 backdrop-blur-xl sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" className="rounded-md p-1.5 text-muted lg:hidden" aria-label="Open menu" onClick={() => setNavOpen(true)}>
              <Menu size={18} />
            </button>
            <div className="flex min-w-0 items-center gap-2.5 text-[13px]">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-line bg-white/[0.04] text-[11px] font-semibold text-muted">NE</span>
              <span className="truncate font-medium text-fg">{ORG.name}</span>
              <span className="hidden text-dim sm:inline">/</span>
              <span className="hidden truncate text-muted sm:inline">Data through {fullDayLabel(ORG.dataEnd)}</span>
            </div>
            <Chip tone="neutral" className="hidden md:inline-flex">Demo dataset</Chip>
          </div>
          <div className="flex items-center gap-3">
            <Notifications />
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-electric/60 to-violet/60 text-[12px] font-semibold text-white">
                {CURRENT_USER.initials}
              </span>
              <div className="hidden leading-tight xl:block">
                <div className="text-[13px] font-medium">{CURRENT_USER.name}</div>
                <div className="text-[11.5px] text-muted">{CURRENT_USER.role}</div>
              </div>
            </div>
          </div>
        </header>
        <main className="flex-1 px-4 pt-6 pb-10 sm:px-7">
          {serviceError && (
            <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-rose/30 bg-rose/10 px-4 py-2.5 text-sm text-rose">
              <span>{serviceError}</span>
              <button type="button" onClick={() => dismissError('')} aria-label="Dismiss service error"><X size={16} /></button>
            </div>
          )}
          <Outlet />
        </main>
      </div>
      {rateOpen && <RateCardDialog onClose={() => setRateOpen(false)} />}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em]" style={{ fontStretch: '94%' }}>
          {title}
        </h1>
        <p className="mt-1 max-w-[70ch] text-[13.5px] text-muted">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

