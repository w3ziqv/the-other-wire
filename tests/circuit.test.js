const assert = require('node:assert/strict');
const circuit = require('../circuit.js');

// Independent truth table for the three possible connections to each lamp.
function expected(mask) {
  const [a,b,c,ab,bc] = [1,2,4,8,16].map(bit => Boolean(mask & bit));
  const A = a || ab && (b || bc && c);
  const B = b || ab && a || bc && c;
  const C = c || bc && (b || ab && a);
  return Number(A) + 2 * B + 4 * C;
}

for (let mask = 0; mask < 32; mask++) {
  assert.equal(circuit.lights(mask), expected(mask));
  for (let lamp = 0; lamp < 3; lamp++) {
    const path = circuit.path(mask, lamp);
    if (!path) continue;
    let current = lamp;
    for (const id of path) {
      assert.ok(mask & (1 << (id - 1)));
      if (id < 4) {
        assert.equal(current, id - 1);
        current = -1;
      } else {
        const left = id - 4;
        assert.ok(current === left || current === left + 1);
        current = current === left ? left + 1 : left;
      }
    }
    assert.equal(current, -1);
  }
  const fails = [1,2,4,8,16].some(bit => expected(mask & ~bit) !== 7);
  assert.equal(Boolean(circuit.weakLink(mask)), fails);
}

for (let start = 0; start < 32; start++) {
  for (let locks = 0; locks < 32; locks++) {
    // Enumerate reachable states in order of increasing number of moves.
    const distances = new Map([[start,0]]);
    const best = [];
    for (const [mask, distance] of distances) {
      best[expected(mask)] ??= distance;
      for (const bit of [1,2,4,8,16]) {
        if (!(locks & bit) && !distances.has(mask ^ bit)) distances.set(mask ^ bit, distance + 1);
      }
    }
    for (let goal = 0; goal < 8; goal++) {
      const solution = circuit.solve(start, locks, goal);
      assert.equal(solution?.moves, best[goal]);
      const draft = {start, locks, goal};
      assert.deepEqual(circuit.decode(circuit.encode(draft)), best[goal] ? draft : null);
    }
  }
}
assert.equal(circuit.decode('zzzzz'), null);
assert.equal(circuit.decode('01028'), null);
for (let v = 1; v <= 4; v++) {
  assert.deepEqual(circuit.meter(v,true), {amps:0, watts:0});
  assert.equal(circuit.meter(v,false).amps, v / 10);
  assert.ok(Math.abs(circuit.meter(v,false).watts - v * v / 10) < 1e-10);
}
console.log('Passed: 32 switch states, 8192 puzzle configurations and all meter settings.');

// A fault in 1, 2 or 3 shows up with both bridges open. With only 2
// and 4 closed, A distinguishes a bad switch 4 from a bad switch 5.
for (let fault = 0; fault < 5; fault++) {
  let suspects = [0,1,2,3,4];
  for (const mask of [7,10]) {
    const reading = expected(mask & ~(1 << fault));
    suspects = circuit.diagnose(suspects,mask,reading);
  }
  assert.deepEqual(suspects,[fault]);
}
console.log('All five hidden faults can be diagnosed.');

for (const [material, on] of Object.entries({gap:false, touch:true, paper:false, foil:true})) {
  assert.equal(circuit.conducts(material), on);
}
console.log('All four contact states passed.');

// No setting of switches 1–4 makes closing 5 turn both dark lamps B and C on.
for (let mask = 0; mask < 16; mask++) {
  if ((expected(mask) & 6) === 0) assert.equal(expected(mask | 16) & 6, 0);
}
console.log('All 16 starting states of the bridge question checked.');
