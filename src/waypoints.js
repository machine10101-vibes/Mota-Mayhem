// Tasks retain references to their actual plot or station. No positions are saved.
export function chooseTarget(candidates, player, previous) {
  let best, score = Infinity;
  for (const candidate of candidates) {
    if (candidate.point === previous) return candidate;
    const {x,z} = candidate.point;
    const d = (x-player.x)**2 + (z-player.z)**2;
    if (d < score) { best = candidate; score = d; }
  }
  return best;
}

export function nextWaypoint(target, player, world) {
  const {house, greenhouse, shed, warehouse} = world;
  const {x,z,y} = player;
  const zone = target.zone;
  const home = zone === 'HOUSE' || zone === 'LOFT';
  const inside = house.contains(x,z);
  const step = (x,y,z,label) => ({x,y,z,label});
  if (inside) {
    if (y > 2.2 && zone !== 'LOFT') return step(-15.1,3.85,-15.7,'Stairs down');
    if (y <= 2.2 && zone === 'LOFT') return step(-15.1,1.25,-19.1,'Stairs up');
    if (!home) return step(0,1.3,-13.2,'House exit');
  }
  if (shed.contains(x,z) && zone !== 'SHED') return step(shed.door.x,0.7,-2.2,'Shed exit');
  if (greenhouse.contains(x,z) && zone !== 'GLASSHOUSE') return step(-16,0.6,-5.8,'Glasshouse exit');
  if (warehouse.contains(x,z) && zone !== 'WAREHOUSE') return step(23,0.6,0,'Warehouse exit');
  if (home && !inside) return step(0,1.4,house.open ? -14.6 : -13.15,house.open ? 'Enter house' : 'House door');
  if (zone === 'SHED' && !shed.contains(x,z))
    return step(shed.door.x,0.7,shed.open ? -2.9 : shed.door.z,shed.open ? 'Enter shed' : 'Shed door');
  if (zone === 'GLASSHOUSE' && !greenhouse.contains(x,z)) return step(-16,0.6,-6.8,'Glasshouse entry');
  if (zone === 'WAREHOUSE' && !warehouse.contains(x,z)) {
    if (x < 19.9) return step(20,0.6,0,'East gate');
    return step(warehouse.open ? 23.7 : 23.05,0.6,0,warehouse.open ? 'Enter warehouse' : 'Warehouse door');
  }
  const p = target.point;
  return step(p.x, target.height ?? p.y ?? 0.6, p.z,target.label);
}

export function bearing(dx,dz,yaw) {
  // Camera-relative heading, clockwise from screen up.
  return Math.atan2(dx*Math.cos(yaw) - dz*Math.sin(yaw), -dz*Math.cos(yaw) - dx*Math.sin(yaw));
}

export function needsWater(d) {
  return !d.locked && (d.state === 'growing' || d.state === 'ripening') && d.water <= 0.7;
}
