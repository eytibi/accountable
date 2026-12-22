/** Money formatting (R-GEN-4). Values are whole US dollars; anything else is rounded for display. */

const full = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

export function formatMoney(value: number): string {
  // Avoid "-$0" for tiny negatives after rounding.
  const rounded = Math.round(value) || 0;
  return full.format(rounded);
}

/** A short form for tiles, such as $1.2M or $72.3k, with the full amount for the hover text. */
export function formatMoneyShort(value: number): { short: string; full: string } {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  const trim = (n: number) => n.toFixed(1).replace(/\.0$/, "");
  let short: string;
  if (abs >= 999_950) short = `${sign}$${trim(abs / 1_000_000)}M`;
  else if (abs >= 10_000) short = `${sign}$${trim(abs / 1_000)}k`;
  else short = formatMoney(value);
  return { short, full: formatMoney(value) };
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}
