// JetStream-class deterministic JS benchmark kernels (ES2023, zero host APIs).
// Runs identically under stock `bun` (JSC) and `ay run` (`boa_engine 0.22`, zero JSC).

function benchRichards(iterations) {
  let count = 0;
  let holdCount = 0;
  const tasks = new Array(6);
  for (let i = 0; i < 6; i++) tasks[i] = { id: i, state: 1, work: (i + 1) * 7 };
  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 0; i < 6; i++) {
      const t = tasks[i];
      if ((t.state & 1) !== 0) {
        t.work = (t.work * 3 + iter) & 0xffff;
        count += 1;
        if ((t.work & 3) === 0) holdCount += 1;
      }
    }
  }
  return (count ^ holdCount) >>> 0;
}

function benchNBody(steps) {
  const bodies = [
    { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, m: 39.47841760435743 },
    { x: 4.8414314424647209, y: -1.16032004402742839, z: -0.103622044471123109, vx: 0.606326392995832, vy: 2.81198684491626, vz: -0.0252183616598876, m: 0.03769367487038949 },
    { x: 8.34336671824457987, y: 4.12479856412430479, z: -0.403523417114321381, vx: -1.0107743461787924, vy: 1.8256623712304119, vz: 0.00841576137658415, m: 0.011286326131968767 },
    { x: 12.894369562139131, y: -15.1111514016986312, z: -0.223307578892655734, vx: 1.0827910064415354, vy: 0.8687130181696082, vz: -0.010832637401363636, m: 0.0017237240570597112 },
  ];
  const dt = 0.01;
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < bodies.length; i++) {
      const bi = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const bj = bodies[j];
        const dx = bi.x - bj.x;
        const dy = bi.y - bj.y;
        const dz = bi.z - bj.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        const mag = dt / (d2 * Math.sqrt(d2));
        bi.vx -= dx * bj.m * mag;
        bi.vy -= dy * bj.m * mag;
        bi.vz -= dz * bj.m * mag;
        bj.vx += dx * bi.m * mag;
        bj.vy += dy * bi.m * mag;
        bj.vz += dz * bi.m * mag;
      }
    }
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.x += dt * b.vx;
      b.y += dt * b.vy;
      b.z += dt * b.vz;
    }
  }
  let energy = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    energy += 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
  }
  return Math.round(energy * 1e6);
}

function benchRayTrace(size) {
  let hits = 0;
  const cx = 0;
  const cy = 0;
  const cz = -5;
  const r2 = 1.69;
  for (let y = 0; y < size; y++) {
    const dy = (y / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const dx = (x / size) * 2 - 1;
      const dz = -1;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const rx = dx * invLen;
      const ry = dy * invLen;
      const rz = dz * invLen;
      const b = 2 * (-cx * rx - cy * ry - cz * rz);
      const c = cx * cx + cy * cy + cz * cz - r2;
      if (b * b - 4 * c >= 0) hits += 1;
    }
  }
  return hits;
}

function benchCryptoBitwise(rounds) {
  let h0 = 0x6a09e667 | 0;
  let h1 = 0xbb67ae85 | 0;
  let h2 = 0x3c6ef372 | 0;
  let h3 = 0xa54ff53a | 0;
  for (let i = 0; i < rounds; i++) {
    const t1 = (h3 + (((h1 >>> 6) | (h1 << 26)) ^ ((h1 >>> 11) | (h1 << 21))) + ((h1 & h2) ^ (~h1 & h3)) + i) | 0;
    const t2 = ((((h0 >>> 2) | (h0 << 30)) ^ ((h0 >>> 13) | (h0 << 19))) + ((h0 & h1) ^ (h0 & h2) ^ (h1 & h2))) | 0;
    h3 = h2;
    h2 = h1;
    h1 = (h0 + t1) | 0;
    h0 = (t1 + t2) | 0;
  }
  return (h0 ^ h1 ^ h2 ^ h3) >>> 0;
}

function benchJsonAst(nodes) {
  const arr = [];
  for (let i = 0; i < nodes; i++) {
    arr.push({ id: i, tag: i % 2 === 0 ? "div" : "span", w: (i * 13) % 640, active: (i & 1) === 0 });
  }
  const s = JSON.stringify({ root: arr });
  const parsed = JSON.parse(s);
  let sum = 0;
  for (let i = 0; i < parsed.root.length; i++) sum += parsed.root[i].w;
  return sum;
}

const checksum = {
  richards: benchRichards(4000),
  nbody: benchNBody(4000),
  raytrace: benchRayTrace(96),
  crypto: benchCryptoBitwise(20000),
  jsonAst: benchJsonAst(600),
};
JSON.stringify(checksum);
