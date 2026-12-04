/** Display formatting. Rounding happens only here, never in the analytics layer. */

export function usd(v: number, decimals?: number): string {
  if (decimals !== undefined) {
    return v.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }
  if (v === 0) return '$0';
  const abs = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}k`;
  return `${sign}$${abs.toFixed(abs < 10 ? 2 : 0)}`;
}

/** Full-precision currency for tables and reconciliation. */
export function usdFull(v: number): string {
  return v.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function compact(v: number, digits = 1): string {
  const abs = Math.abs(v);
  if (abs >= 1e12) return `${(v / 1e12).toFixed(digits)}T`;
  if (abs >= 1e9) return `${(v / 1e9).toFixed(digits)}B`;
  if (abs >= 1e6) return `${(v / 1e6).toFixed(digits)}M`;
  if (abs >= 1e3) return `${(v / 1e3).toFixed(digits)}k`;
  return v.toFixed(0);
}

export function num(v: number): string {
  return Math.round(v).toLocaleString('en-US');
}

export function pct(v: number, digits = 1): string {
  return `${(v * 100).toFixed(digits)}%`;
}

export function signedPct(v: number | null, digits = 1): string {
  if (v === null) return 'n/a';
  return `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(digits)}%`;
}

export function ms(v: number): string {
  return v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`;
}
