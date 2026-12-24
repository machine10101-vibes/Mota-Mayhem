import test from 'node:test';
import assert from 'node:assert/strict';
import { orderQuote, saleQuote, tradeJars, jarPrice } from '../src/economy.js';
import { seasonalMarketMultiplier } from '../src/seasons.js';
import { buildStandModel } from '../src/estate.js';

const rate = seasonalMarketMultiplier(3);
function farm() {
  return {
    mota:88, jars:{A:5,AA:3,AAA:4,AAAA:2},
    buyerOrder:{day:3,grade:'AAA',count:2,bonus:86,claimed:false}
  };
}

test('the posted buyer price includes the bonus and excludes ordinary sales', () => {
  const f = farm();
  assert.deepEqual(orderQuote(f.jars,f.buyerOrder,rate),{held:2,ready:true,base:143,payout:229});
  const all = saleQuote(f.jars,f.buyerOrder,rate);
  assert.equal(all.n,12);
  assert.equal(all.mota,599);
  assert.equal(all.free.AAA,2);
  assert.deepEqual(f,farm());
});

test('selecting individual grades leaves the exact order intact and pays it once', () => {
  const f = farm();
  const selected = {A:1,AAA:1};
  const quote = saleQuote(f.jars,f.buyerOrder,rate,selected);
  assert.equal(quote.mota,85);
  assert.equal(tradeJars(f,3,rate,selected).mota,quote.mota);
  assert.deepEqual(f.jars,{A:4,AA:3,AAA:3,AAAA:2});
  assert.equal(f.buyerOrder.claimed,false);
  assert.deepEqual(tradeJars(f,3,rate,'order'),{n:2,mota:229,reputation:35});
  assert.equal(f.jars.AAA,1);
  assert.equal(tradeJars(f,3,rate,'order'),null);
  assert.equal(f.mota,402);
});

test('a partial buyer order is protected when selling all other stock', () => {
  const f = farm();
  f.jars.AAA=1;
  const before = structuredClone(f);
  assert.equal(tradeJars(f,3,rate,'order'),null);
  assert.equal(tradeJars(f,3,rate,{AAA:1}),null);
  assert.deepEqual(f,before);
  const offer=saleQuote(f.jars,f.buyerOrder,rate);
  assert.equal(tradeJars(f,3,rate,offer.free).mota,offer.mota);
  assert.deepEqual(f.jars,{A:0,AA:0,AAA:1,AAAA:0});
});

test('no partial debits on stale, unavailable, empty or malformed requests', () => {
  const f = farm();
  for (const count of [3, -1, 0.2, '1', NaN, Infinity]) {
    assert.equal(tradeJars(f,3,rate,{A:1,AAA:count}),null);
  }
  for (const selection of [null,{},undefined,{A:0}]) assert.equal(tradeJars(f,3,rate,selection),null);
  for (const selection of ['order',{A:4}]) assert.equal(tradeJars(f,2,rate,selection),null);
  assert.deepEqual(f,farm());
});

test('the total is rounded per grade across the entire seasonal calendar', () => {
  for (let day=1;day<=112;day++) {
    const multiplier=seasonalMarketMultiplier(day);
    const f=farm();
    const offer=saleQuote(f.jars,f.buyerOrder,multiplier);
    const prices=[5*3*4,3*5*6,2*7*9,2*9*14];
    assert.equal(offer.mota,prices.reduce((sum,n)=>sum+Math.round(n*multiplier),0));
  }
  assert.notEqual(jarPrice('A',5,rate),5*jarPrice('A',1,rate));
});

test('porch sign, hanging lamp cages and counter remain clear of the center opening', () => {
  const model=buildStandModel();
  for (const x of [-19,19]) {
    assert.ok(model.has(x,18,13) && model.has(x,24,13));
    assert.ok(!model.has(x,21,13));
  }
  assert.ok(model.has(0,45,-1));
  assert.ok(model.has(0,15,0));
  for(let y=24;y<30;y++) assert.ok(!model.has(0,y,2));
});
