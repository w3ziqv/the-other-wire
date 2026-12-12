// Bits 0, 1, 2 connect A, B, C to the negative terminal.
// Bits 3 and 4 join A-B and B-C on the return side.
// The positive terminal is permanently connected to all three bulbs.
const circuit = {
  // Check for a direct wire first. Walk through each closed bridge
  // until a return wire is found or there is nowhere left to go.
  path(mask, lamp) {
    const queue = [{node:lamp, via:[]}];
    const seen = new Set([lamp]);
    for (const {node, via} of queue) {
      if (mask & (1 << node)) return [...via, node + 1];
      for (const neighbor of [node - 1, node + 1]) {
        if (neighbor < 0 || neighbor > 2 || seen.has(neighbor)) continue;
        const bridge = Math.min(node, neighbor) + 4;
        if (mask & (1 << (bridge - 1))) {
          seen.add(neighbor);
          queue.push({node:neighbor, via:[...via, bridge]});
        }
      }
    }
    return null;
  },
  lights(mask) {
    let connected = 0;
    for (let i = 0; i < 3; i++) {
      if (this.path(mask, i)) connected |= 1 << i;
    }
    return connected;
  },
  count(mask) {
    return mask.toString(2).split('1').length - 1;
  },
  solve(start, locks, goal) {
    let best = null;
    for (let mask = 0; mask < 32; mask++) {
      const changes = start ^ mask;
      if ((changes & locks) || this.lights(mask) !== goal) continue;
      const moves = this.count(changes);
      if (!best || moves < best.moves) best = {moves, changes};
    }
    return best;
  },
  // A faulty switch looks normal but never makes electrical contact.
  diagnose(candidates, switches, observed) {
    return candidates.filter(i => this.lights(switches & ~(1 << i)) === observed);
  },
  weakLink(mask) {
    for (let i = 0; i < 5; i++) {
      const lost = 7 ^ this.lights(mask & ~(1 << i));
      if (lost) return {n: i + 1, lost};
    }
    return null;
  },
  encode({start, locks, goal}) {
    const hex = n => n.toString(16).padStart(2, '0');
    return (hex(start) + hex(locks) + goal).toUpperCase();
  },
  decode(value) {
    if (!/^[01][0-9a-f][01][0-9a-f][0-7]$/i.test(value)) return null;
    const start = parseInt(value.slice(0, 2), 16);
    const locks = parseInt(value.slice(2, 4), 16);
    const goal = Number(value[4]);
    return this.solve(start, locks, goal)?.moves ? {start, locks, goal} : null;
  },
  conducts(contact) {
    return contact === 'touch' || contact === 'foil';
  },
  meter(volts, open) {
    const amps = open ? 0 : volts / 10;
    return {amps, watts: amps * volts};
  }
};

if (typeof module !== 'undefined') module.exports = circuit;
