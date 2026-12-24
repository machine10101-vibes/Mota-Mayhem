// All times are simulation seconds. Saved batches keep their existing t, hold and cure.
export const DRY_TIME = 84;
export const CURE_TIME = 96;
export const HANG_GRACE = 60;
export const VENT_START = 0.4;
export const PERFECT_END = 0.46;
export const VENT_END = 0.62;

export function jarDue(it) {
  return !!it?.needsBurp && !it.burped && !it.missed && !it.sealed && it.cure >= VENT_START && it.cure < VENT_END;
}

export function batchClock(it, hook) {
  const left = seconds => Math.max(0, Math.ceil(seconds));
  if (hook) {
    if (it.dry < 1) return {label:'Until dry',seconds:left((1-it.dry)*DRY_TIME),tone:'blue'};
    if (it.dropped) return {label:'Overdry',seconds:null,tone:'red'};
    return {label:'Until overdry',seconds:left(HANG_GRACE-it.hold),tone:'green'};
  }
  if (jarDue(it)) {
    const perfect = it.cure <= PERFECT_END;
    return {label:perfect ? 'Perfect' : 'Time left',seconds:left(((perfect ? PERFECT_END : VENT_END)-it.cure)*CURE_TIME),tone:'gold'};
  }
  if (!it.missed && !it.burped && it.cure < VENT_START)
    return {label:'Until burp',seconds:left((VENT_START-it.cure)*CURE_TIME),tone:'violet'};
  return {label:'Until cured',seconds:left((1-it.cure)*CURE_TIME),tone:it.missed ? 'red' : 'green'};
}

// A pinned batch wins when reachable. Otherwise rescue the next expiring
// batch before inspecting idle stations. Never reach through a side wall.
export function shedFocus(shed, player, carrying, pinned) {
  if (!shed.contains(player.x,player.z)) return null;
  const room = shed.cureJars.some(j => !j.item);
  let best = null;
  function consider(kind,ref,x,z,reach,rank,deadline = 0) {
    const d2 = (x-player.x)**2 + (z-player.z)**2;
    if (d2 > reach*reach) return;
    if (ref === pinned) rank = 6;
    if (best && (best.rank > rank || (best.rank === rank &&
        (best.deadline < deadline || (best.deadline === deadline && best.d2 <= d2))))) return;
    best = {kind,ref,x,z,d2,rank,deadline};
  }
  for (const h of shed.hooks) {
    const it = h.item;
    const ready = room && it?.dry >= 1;
    const rank = ready ? (it.dropped ? 3 : 4) : !it && carrying ? 2 : it ? 1 : 0;
    consider('hook',h,h.x,h.z+0.4,1.35,rank,ready ? -(it.hold || 0) : 0);
  }
  for (const j of shed.cureJars) {
    const it = j.item;
    if (!it) continue;
    const due = jarDue(it);
    const approach = j.x < 16 ? 0.55 : -0.55;
    consider('jar',j,j.x+approach,j.z,due ? 2.4 : 1.2,due ? 5 : 1,due ? -it.cure : 0);
  }
  return best;
}

export function supplyQuote(item, packs, balance) {
  if (!Number.isSafeInteger(packs) || packs < 1 || packs > 99) return null;
  const cost = item.cost * packs;
  return {cost, units:item.n*packs, shortfall:Math.max(0,cost-balance)};
}
