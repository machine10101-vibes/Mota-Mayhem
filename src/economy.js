import { VENT_START, VENT_END, PERFECT_END } from './workshop.js';
const GRADES = ['A', 'AA', 'AAA', 'AAAA'];

export function saleableJars(jars = {}, order = null) {
  const keepGrade = order && !order.claimed && GRADES.includes(order.grade) ? order.grade : null;
  const keepCount = keepGrade ? Math.max(0, Math.floor(Number(order.count) || 0)) : 0;
  return Object.fromEntries(GRADES.map((grade) => {
    const stocked = Math.max(0, Math.floor(Number(jars?.[grade]) || 0));
    const protectedCount = grade === keepGrade ? Math.min(stocked, keepCount) : 0;
    return [grade, stocked - protectedCount];
  }));
}

export function burpJar(item) {
  if (!item || item.sealed || !item.needsBurp || item.burped || item.missed) return null;
  const cure = Number(item.cure);
  if (!Number.isFinite(cure) || cure < VENT_START || cure >= VENT_END) return null;
  const perfect = cure <= PERFECT_END;
  const index = GRADES.indexOf(item.grade);
  const upgraded = perfect && index >= 0 && index < GRADES.length - 1;
  if (upgraded) item.grade = GRADES[index + 1];
  item.burped = true;
  item.needsBurp = false;
  return { perfect, upgraded };
}

export const MOTA_PER_G = { A: 4, AA: 6, AAA: 9, AAAA: 14 };
export function gramsFor(grade) {
  return grade === 'AAAA' ? 9 : grade === 'AAA' ? 7 : grade === 'AA' ? 5 : 3;
}

export function jarPrice(grade, count, rate) {
  // Apply the market rate once per grade, preserving the original rounding.
  return Math.round(count * gramsFor(grade) * MOTA_PER_G[grade] * rate);
}

export function saleQuote(jars, order, rate, selection = null) {
  const free = saleableJars(jars, order);
  const quantities = selection ?? free;
  let n = 0, mota = 0;
  for (const grade of GRADES) {
    const count = quantities[grade] ?? 0;
    if (!Number.isSafeInteger(count) || count < 0 || count > free[grade]) return null;
    n += count;
    mota += jarPrice(grade, count, rate);
  }
  return { n, mota, free };
}

export function orderQuote(jars, order, rate) {
  const held = order.claimed ? 0 : Math.min(jars[order.grade] || 0, order.count);
  const base = jarPrice(order.grade,order.count,rate);
  return {held, base, payout:base + order.bonus, ready:!order.claimed && held === order.count};
}

// The button and the transaction use the same quote. Nothing is debited when
// the order rolls over or a requested quantity no longer fits the free stock.
export function tradeJars(state, day, rate, selection) {
  const {jars, buyerOrder:order} = state;
  if (order?.day !== day) return null;
  if (selection === 'order') {
    const quote = orderQuote(jars,order,rate);
    if (!quote.ready) return null;
    jars[order.grade] -= order.count;
    order.claimed = true;
    state.mota += quote.payout;
    return {mota:quote.payout, n:order.count, reputation:35};
  }
  if (!selection || typeof selection !== 'object') return null;
  const quote = saleQuote(jars,order,rate,selection);
  if (!quote?.n) return null;
  for (const grade of GRADES) jars[grade] = (jars[grade] || 0) - (selection[grade] || 0);
  state.mota += quote.mota;
  return {mota:quote.mota, n:quote.n, reputation:0};
}
