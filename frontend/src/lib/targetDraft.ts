export type SortKey = 'symbol' | 'category' | 'allocation';
export type SortDir = 'asc' | 'desc';

// Pure reorder helper — sorts a copy of the draft rows by symbol or category (alpha) or
// allocation (numeric). Rows with a blank symbol / category always sink to the bottom,
// regardless of direction, so half-filled rows don't wander into the middle.
export function sortDraftItems<T extends { symbol: string; category: string; allocation_pct: string }>(
  rows: T[],
  key: SortKey,
  dir: SortDir,
): T[] {
  const factor = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === 'allocation') {
      return factor * ((parseFloat(a.allocation_pct) || 0) - (parseFloat(b.allocation_pct) || 0));
    }
    const av = a[key].trim().toLowerCase();
    const bv = b[key].trim().toLowerCase();
    if (!av && !bv) return 0;
    if (!av) return 1;
    if (!bv) return -1;
    return factor * av.localeCompare(bv);
  });
}

// Dollar value of an allocation percentage against a hypothetical investable
// capital — simply pct/100 * capital, with non-numeric input treated as 0.
export function allocationValue(pct: string | number, capital: number): number {
  const p = typeof pct === 'string' ? parseFloat(pct) : pct;
  return ((Number.isFinite(p) ? p : 0) / 100) * capital;
}
