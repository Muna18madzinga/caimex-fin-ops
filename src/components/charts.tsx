export interface TooltipRow {
  label: string;
  value: string;
  color?: string;
  dashed?: boolean;
}

interface TooltipPayloadItem {
  name?: string | number;
  value?: number | string | (number | string)[];
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

export function ChartTooltip({
  active, payload, label, title, format, rows,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
  title?: (label: string | number | undefined, payload: TooltipPayloadItem[]) => string;
  format?: (v: number, key: string) => string;
  rows?: (payload: TooltipPayloadItem[]) => TooltipRow[];
}) {
  if (!active || !payload?.length) return null;
  const items: TooltipRow[] = rows
    ? rows(payload)
    : payload
        .filter((p) => p.value !== null && p.value !== undefined && !Array.isArray(p.value))
        .map((p) => ({ label: String(p.name ?? p.dataKey), value: format ? format(Number(p.value), String(p.dataKey)) : String(p.value), color: p.color }));
  return (
    <div className="min-w-[180px] rounded-xl border border-line-strong bg-ink-900/95 px-3 py-2.5 text-[12px] shadow-2xl backdrop-blur">
      <div className="mb-1.5 font-medium text-fg">{title ? title(label, payload) : String(label ?? '')}</div>
      <div className="space-y-1">
        {items.map((it) => (
          <div key={it.label} className="flex items-center justify-between gap-5">
            <span className="flex items-center gap-1.5 text-muted">
              {it.color && <span className="h-2 w-2 rounded-full" style={{ background: it.color }} />}
              {it.label}
            </span>
            <span className="num font-medium text-fg">{it.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
