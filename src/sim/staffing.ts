/** One place in a trade is one job. A preference follows the person, not the building. */
export type Trade = 'farm' | 'lumber' | 'quarry' | 'study' | 'healer';
export type Priority = 'prefer' | 'auto' | 'never';
export interface Worker {
  id: string; x: number; z: number;
  site?: string;
  priority?: Partial<Record<Trade, Priority>>;
  skill?: Partial<Record<Trade, number>>;
}
export interface Workplace {
  id: string; x: number; z: number;
  kind: Trade;
  limit: number;
  /** 0 closed or no work, 1 ordinary, 2 pressing, 3 urgent. */
  need: number;
}

function value(w: Worker, site: Workplace, first: boolean) {
  const priority = w.priority?.[site.kind];
  if (priority === 'never') return 0;
  // One more useful assignment is worth more than all bonuses in a village of 300.
  // Give a second hand to an urgent job before an ordinary job, but spread people
  // across sites when needs are equal or just one step apart.
  const job = 1_000_000 + (priority === 'prefer' ? 1800 : 0)
    + (site.need - 1) * 300 + (first ? 450 : 0);
  // Keep walking worth less than one skill rank, even across the whole yard.
  // Staying is worth two ranks, so a master can still relieve a beginner.
  const dx = w.x - site.x, dz = w.z - site.z;
  const walk = Math.min(20, Math.sqrt(dx * dx + dz * dz) / 2);
  return job + (w.skill?.[site.kind] ?? 0) * 24 + (w.site === site.id ? 48 : 0) - walk;
}

const byId = (a: { id: string }, b: { id: string }) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** Match the whole crew at once so that a flexible worker doesn't take the only
 * job another can do. Zero-value pairs stand for leaving somebody idle. */
export function assignWork(workers: readonly Worker[], sites: readonly Workplace[]): Map<string, string> {
  const result = new Map<string, string>();
  const slots = sites.filter(s => s.limit >= 1 && s.need > 0).sort(byId)
    .flatMap(site => site.limit >= 2 ? [{ site, first: true }, { site, first: false }] : [{ site, first: true }]);
  if (!slots.length || !workers.length) return result;
  const crew = [...workers].sort(byId);
  // Put the shorter side in rows. This keeps a large yard with few villagers cheap.
  const peopleFirst = crew.length <= slots.length;
  const rows = Math.min(crew.length, slots.length), cols = Math.max(crew.length, slots.length);
  const cost = new Float64Array((rows + 1) * (cols + 1));
  for (let i = 1; i <= rows; i++) for (let j = 1; j <= cols; j++) {
    const worker = crew[(peopleFirst ? i : j) - 1], slot = slots[(peopleFirst ? j : i) - 1];
    cost[i * (cols + 1) + j] = -value(worker, slot.site, slot.first);
  }
  const match = matchRows(cost, rows, cols);
  for (let j = 1; j <= cols; j++) {
    const i = match[j];
    if (!i || !cost[i * (cols + 1) + j]) continue;
    result.set(crew[(peopleFirst ? i : j) - 1].id, slots[(peopleFirst ? j : i) - 1].site.id);
  }
  return result;
}

/** Rectangular Hungarian algorithm. Grow one alternating path per row, then
 * shift its occupants into the free column. Row and column zero are sentinels. */
function matchRows(cost: Float64Array, rows: number, cols: number) {
  const rowPrice = new Float64Array(rows + 1), colPrice = new Float64Array(cols + 1);
  const rowAt = new Int32Array(cols + 1), previous = new Int32Array(cols + 1);
  const slack = new Float64Array(cols + 1), seen = new Uint8Array(cols + 1);
  for (let row = 1; row <= rows; row++) {
    rowAt[0] = row;
    slack.fill(Infinity);
    seen.fill(0);
    let col = 0;
    do {
      seen[col] = 1;
      const i = rowAt[col];
      let step = Infinity, next = 0;
      for (let j = 1; j <= cols; j++) if (!seen[j]) {
        const gap = cost[i * (cols + 1) + j] - rowPrice[i] - colPrice[j];
        if (gap < slack[j]) { slack[j] = gap; previous[j] = col; }
        if (slack[j] < step || (slack[j] === step && rowAt[next] && !rowAt[j])) {
          step = slack[j]; next = j;
        }
      }
      for (let j = 0; j <= cols; j++) {
        if (seen[j]) { rowPrice[rowAt[j]] += step; colPrice[j] -= step; }
        else slack[j] -= step;
      }
      col = next;
    } while (rowAt[col]);
    while (col) { rowAt[col] = rowAt[previous[col]]; col = previous[col]; }
  }
  return rowAt;
}
