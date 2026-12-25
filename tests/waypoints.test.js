import test from 'node:test';
import assert from 'node:assert/strict';
import { bearing, chooseTarget, needsWater, nextWaypoint } from '../src/waypoints.js';

const room = (x0,x1,z0,z1) => ({contains:(x,z) => x>=x0 && x<=x1 && z>=z0 && z<=z1});
function farm() {
  return {
    house:room(-19,19,-24,-14),
    shed:{...room(10,19,-10,-2.5),door:{x:14.6,z:-2}},
    greenhouse:room(-19,-13,-12,-6),
    warehouse:room(23.5,30,-5,5),
  };
}
const player = {x:0,y:0,z:0};

test('tracking picks the nearest eligible goal, stays put, then advances and clears', () => {
  const a = {point:{x:1,z:2}}, b = {point:{x:5,z:0}};
  assert.equal(chooseTarget([b,a],player),a);
  assert.equal(chooseTarget([b,a],b.point,a.point),a);
  assert.equal(chooseTarget([b],player,a.point),b);
  assert.equal(chooseTarget([],player,b.point),undefined);
});

test('camera-relative direction follows a quarter-turn and a half-turn', () => {
  assert.equal(bearing(0,-1,0),0);
  assert.equal(bearing(1,0,0),Math.PI/2);
  assert.ok(Math.abs(bearing(0,-1,Math.PI/2)-Math.PI/2)<1e-8);
  assert.ok(Math.abs(bearing(0,1,Math.PI))<1e-8);
});

test('a shed task leads through the door to a particular hook', () => {
  const world=farm(), target={zone:'SHED',point:{x:15,z:-8},height:1.9,label:'Drying rack'};
  assert.equal(nextWaypoint(target,player,world).label,'Shed door');
  world.shed.open=true;
  assert.equal(nextWaypoint(target,player,world).label,'Enter shed');
  assert.deepEqual(nextWaypoint(target,{x:16,y:0,z:-5},world),{x:15,y:1.9,z:-8,label:'Drying rack'});
});

test('routes from the loft to the warehouse use stairs, exit, gate and door', () => {
  const target={zone:'WAREHOUSE',point:{x:25,z:4},label:'Pot'};
  const world=farm();
  const step=(x,y,z)=>nextWaypoint(target,{x,y,z},world).label;
  assert.equal(step(0,4,-17),'Stairs down');
  assert.equal(step(0,1,-17),'House exit');
  assert.equal(step(0,0,0),'East gate');
  assert.equal(step(21,0,0),'Warehouse door');
  world.warehouse.open=true;
  assert.equal(step(22,0,0),'Enter warehouse');
  assert.equal(step(25,0,3),'Pot');
});

test('a loft route leaves the glasshouse and reaches the upper floor', () => {
  const world=farm(),target={zone:'LOFT',point:{x:1,z:-18},label:'Lab'};
  assert.equal(nextWaypoint(target,{x:-16,z:-8,y:0},world).label,'Glasshouse exit');
  assert.equal(nextWaypoint(target,player,world).label,'House door');
  assert.equal(nextWaypoint(target,{x:0,z:-16,y:1},world).label,'Stairs up');
  assert.equal(nextWaypoint(target,{x:0,z:-16,y:4},world).label,'Lab');
});

test('water eligibility includes ripening flowers and excludes finished or locked plants', () => {
  for (const state of ['growing','ripening']) {
    assert.ok(needsWater({state,water:0.7}));
    assert.ok(!needsWater({state,water:0.71}));
    assert.ok(!needsWater({state,water:0,locked:true}));
  }
  for (const state of ['ready','empty']) assert.ok(!needsWater({state,water:0}));
});

test('each yard destination has a distinct nameplate seated on its front rail', async () => {
  const { BEDS, BED_NAMES, bedPlates } = await import('../src/world.js');
  assert.equal(new Set(BED_NAMES).size,BEDS.length);
  const plates=bedPlates();
  const vertices=plates.getAttribute('position');
  const found=new Set();
  for (let i=0; i<vertices.count; i++) {
    const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i);
    const index=BEDS.findIndex(b=> Math.abs(b.x-x)<1.2 && z-b.z>1.9 && z-b.z<2.5);
    assert.ok(index>=0 && y>0.5 && y<1.1);
    found.add(index);
  }
  assert.equal(found.size,BEDS.length);
  plates.dispose();
});
