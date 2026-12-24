import test from 'node:test';
import assert from 'node:assert/strict';
import { shedFocus, batchClock, supplyQuote, jarDue } from '../src/workshop.js';
import { burpJar } from '../src/economy.js';

const room = () => ({contains:(x,z) => x>13.5 && x<18.5 && z<-2.6 && z>-11.5,hooks:[],cureJars:[]});
const jar = (x,z,cure) => ({x,z,item:{grade:'AA',cure,needsBurp:true}});

test('both jar counters are reached from the aisle and never through walls', () => {
  const s=room();
  for (const [x,side] of [[13.95,1],[18.05,-1]]) {
    s.cureJars=[jar(x,-4,0.51)];
    const focus = shedFocus(s,{x:x+side*0.55,z:-4},false);
    assert.equal(focus.d2,0);
    assert.equal(shedFocus(s,{x:x-side,z:-4},false),null);
  }
});

test('the earliest expiring jar wins unless the player has pinned another in range', () => {
  const s=room(), p={x:15,z:-4};
  const first=jar(13.95,-4,0.41),last=jar(13.95,-5,0.6);
  s.cureJars=[first,last];
  assert.equal(shedFocus(s,p,false).ref,last);
  assert.equal(shedFocus(s,p,false,first).ref,first);
  assert.ok(burpJar(last.item));
  assert.equal(shedFocus(s,p,false).ref,first);
  assert.equal(shedFocus(s,{x:16,z:-10},false,first),null);
});

test('rack actions prioritize batches at risk, and a full shelf does not block hanging', () => {
  const s=room(), p={x:15,z:-8};
  const empty={x:15,z:-8},dry={x:15.4,z:-8,item:{dry:1,hold:30}},older={x:15,z:-9,item:{dry:1,hold:54}};
  s.hooks=[empty,dry,older];
  s.cureJars=[{item:null}];
  assert.equal(shedFocus(s,p,true).ref,older);
  older.item.dropped=true;
  assert.equal(shedFocus(s,p,true).ref,dry);
  s.cureJars=[jar(18,-4,0.2)];
  assert.equal(shedFocus(s,p,true).ref,empty);
});

test('the clock matches the bonus and closing boundaries used by the action', () => {
  for (const [cure,expected] of [[0.399,false],[0.4,true],[0.46,true],[0.461,true],[0.62,false]]) {
    const it = jar(14,-4,cure).item;
    assert.equal(jarDue(it),expected);
    const clock=batchClock(it,false);
    const result=burpJar(it);
    assert.equal(Boolean(result),expected);
    if (result) {
      assert.equal(clock.label==='Perfect',result.perfect);
      assert.equal(batchClock(it,false).label,'Until cured');
      assert.equal(jarDue(it),false);
    }
  }
});

test('remaining time distinguishes drying, overdry protection and curing', () => {
  assert.equal(batchClock({dry:0.5},true).seconds,42);
  assert.equal(batchClock({dry:1,hold:52},true).seconds,8);
  assert.equal(batchClock({dry:1,hold:61,dropped:true},true).seconds,null);
  assert.equal(batchClock({cure:0.75,burped:true},false).seconds,24);
});

test('multi-pack quotes use pack price and actual unit counts and reject invalid quantities', () => {
  const item={cost:12,n:4};
  assert.deepEqual(supplyQuote(item,2,24),{cost:24,units:8,shortfall:0});
  assert.deepEqual(supplyQuote(item,3,24),{cost:36,units:12,shortfall:12});
  for (const q of [0,1.5,-1,100,NaN,Infinity,'2']) assert.equal(supplyQuote(item,q,100),null);
});
