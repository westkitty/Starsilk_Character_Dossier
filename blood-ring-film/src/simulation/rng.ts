/**
 * Deterministic PRNG & FNV-1a integer hashing.
 * Never calls Math.random() so identical seeds + actions always yield bit-identical state hashes.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2D(ix: number, iy: number, seed: number): number {
  let h = (seed ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2D(x: number, y: number, seed: number, wrapX?: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const wx0 = wrapX ? ((x0 % wrapX) + wrapX) % wrapX : x0;
  const wx1 = wrapX ? (((x0 + 1) % wrapX) + wrapX) % wrapX : x0 + 1;

  const v00 = hash2D(wx0, y0, seed);
  const v10 = hash2D(wx1, y0, seed);
  const v01 = hash2D(wx0, y0 + 1, seed);
  const v11 = hash2D(wx1, y0 + 1, seed);

  const a = v00 + (v10 - v00) * ux;
  const b = v01 + (v11 - v01) * ux;
  return a + (b - a) * uy;
}

export function fbmSphere(lonNorm: number, latNorm: number, seed: number): number {
  let sum = 0;
  let amp = 0.52;
  let freqX = 4;
  let freqY = 2;
  for (let oct = 0; oct < 4; oct++) {
    sum += amp * valueNoise2D(lonNorm * freqX, latNorm * freqY, seed + oct * 1013, freqX);
    freqX *= 2;
    freqY *= 2;
    amp *= 0.48;
  }
  return sum;
}

export class FnvHasher {
  private hash = 0x811c9dc5;

  updateInt(val: number): void {
    const v = val | 0;
    this.hash ^= v & 0xff;
    this.hash = Math.imul(this.hash, 0x01000193);
    this.hash ^= (v >>> 8) & 0xff;
    this.hash = Math.imul(this.hash, 0x01000193);
    this.hash ^= (v >>> 16) & 0xff;
    this.hash = Math.imul(this.hash, 0x01000193);
    this.hash ^= (v >>> 24) & 0xff;
    this.hash = Math.imul(this.hash, 0x01000193);
  }

  updateFloat(val: number, scale = 10000): void {
    this.updateInt(Math.round(val * scale));
  }

  updateBytes(bytes: Uint8Array): void {
    for (let i = 0; i < bytes.length; i += 4) {
      this.hash ^= bytes[i];
      this.hash = Math.imul(this.hash, 0x01000193);
    }
  }

  digestHex(): string {
    return (this.hash >>> 0).toString(16).padStart(8, '0');
  }
}
