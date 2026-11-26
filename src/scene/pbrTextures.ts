import * as THREE from 'three';
import { GraphicsQuality } from '../types/game';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface PbrTextureLibrary {
  quality: GraphicsQuality;
  asphalt: PbrTextureSet;
  concrete: PbrTextureSet;
  stucco: PbrTextureSet;
  brick: PbrTextureSet;
  ceramicTile: PbrTextureSet;
  metal: PbrTextureSet;
  wood: PbrTextureSet;
  grass: PbrTextureSet;
  stone: PbrTextureSet;
  waterNormal: THREE.CanvasTexture;
  windowFacade: THREE.CanvasTexture;
  windowEmissive: THREE.CanvasTexture;
  windowRoughness: THREE.CanvasTexture;
  plazaPaving: PbrTextureSet;
  dispose: () => void;
}

let cachedLibrary: PbrTextureLibrary | null = null;

function hash2d(x: number, y: number, seed = 1337): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, seed = 1337): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2d(xi, yi, seed);
  const b = hash2d(xi + 1, yi, seed);
  const c = hash2d(xi, yi + 1, seed);
  const d = hash2d(xi + 1, yi + 1, seed);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fbm(x: number, y: number, octaves = 4, seed = 1337): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq, seed + i * 19) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

function heightBufferToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  maxAniso: number,
  repeat = 1
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const tl = height[ym * size + xm];
      const t = height[ym * size + x];
      const tr = height[ym * size + xp];
      const l = height[y * size + xm];
      const r = height[y * size + xp];
      const bl = height[yp * size + xm];
      const b = height[yp * size + x];
      const br = height[yp * size + xp];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;

      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  return tex;
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeat = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeat = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  return tex;
}

function buildAsphaltSet(size: number, maxAniso: number): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 24;
      const ny = (y / size) * 24;
      const macro = fbm(nx * 0.35, ny * 0.35, 3, 11);
      const grain = hash2d(x, y, 91);
      const hVal = macro * 0.45 + grain * 0.55;
      height[y * size + x] = hVal;

      // Dark mineral charcoal asphalt (natural muted value, not black)
      const base = 46 + macro * 20 + (grain - 0.5) * 14;
      const idx = (y * size + x) * 4;
      imgCol.data[idx] = Math.max(25, Math.min(95, base));
      imgCol.data[idx + 1] = Math.max(27, Math.min(98, base + 2));
      imgCol.data[idx + 2] = Math.max(30, Math.min(104, base + 5));
      imgCol.data[idx + 3] = 255;

      const rVal = Math.round(195 + (1 - macro) * 40 + (grain - 0.5) * 20);
      imgRough.data[idx] = rVal;
      imgRough.data[idx + 1] = rVal;
      imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso),
    normalMap: heightBufferToNormalTexture(height, size, 1.4, maxAniso),
    roughnessMap: finalizeDataTexture(cRough, maxAniso),
  };
}

function buildConcreteSet(size: number, maxAniso: number, repeat = 1): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  const gridStep = Math.max(32, Math.floor(size / 4));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * 10, (y / size) * 10, 4, 303);
      const speck = hash2d(x, y, 404) * 0.12;
      const isJoint = x % gridStep < 2 || y % gridStep < 2;
      const hVal = isJoint ? 0.15 : 0.65 + n * 0.25 + speck;
      height[y * size + x] = hVal;

      const tone = isJoint ? 128 : 178 + (n - 0.5) * 32 + speck * 25;
      const idx = (y * size + x) * 4;
      imgCol.data[idx] = tone;
      imgCol.data[idx + 1] = tone - 2;
      imgCol.data[idx + 2] = tone - 5;
      imgCol.data[idx + 3] = 255;

      const rVal = isJoint ? 245 : Math.round(188 + n * 48);
      imgRough.data[idx] = rVal;
      imgRough.data[idx + 1] = rVal;
      imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso, repeat),
    normalMap: heightBufferToNormalTexture(height, size, 1.35, maxAniso, repeat),
    roughnessMap: finalizeDataTexture(cRough, maxAniso, repeat),
  };
}

function buildStuccoSet(size: number, maxAniso: number): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * 14, (y / size) * 14, 4, 512);
      const fine = hash2d(x, y, 519) * 0.18;
      height[y * size + x] = n * 0.8 + fine;

      const lum = Math.round(225 + (n - 0.5) * 26);
      const idx = (y * size + x) * 4;
      imgCol.data[idx] = lum;
      imgCol.data[idx + 1] = lum - 3;
      imgCol.data[idx + 2] = lum - 8;
      imgCol.data[idx + 3] = 255;

      const rVal = Math.round(205 + n * 35);
      imgRough.data[idx] = rVal;
      imgRough.data[idx + 1] = rVal;
      imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso),
    normalMap: heightBufferToNormalTexture(height, size, 1.1, maxAniso),
    roughnessMap: finalizeDataTexture(cRough, maxAniso),
  };
}

function buildBrickSet(size: number, maxAniso: number): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  const rows = 12;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / rowH);
    const yInRow = y % rowH;
    const xShift = (row % 2) * (colW * 0.5);
    for (let x = 0; x < size; x++) {
      const xs = (x + xShift) % size;
      const col = Math.floor(xs / colW);
      const xInCol = xs % colW;
      const mortar = yInRow < 2.2 || xInCol < 2.2;
      const brickSeed = hash2d(col, row, 701);
      const n = fbm((x / size) * 16, (y / size) * 16, 3, 709);

      const idx = (y * size + x) * 4;
      if (mortar) {
        height[y * size + x] = 0.2;
        imgCol.data[idx] = 186;
        imgCol.data[idx + 1] = 179;
        imgCol.data[idx + 2] = 169;
        imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = 240;
      } else {
        height[y * size + x] = 0.72 + n * 0.2;
        const r = Math.round(158 + brickSeed * 36 + (n - 0.5) * 20);
        const g = Math.round(86 + brickSeed * 22 + (n - 0.5) * 14);
        const b = Math.round(64 + brickSeed * 14 + (n - 0.5) * 12);
        imgCol.data[idx] = r;
        imgCol.data[idx + 1] = g;
        imgCol.data[idx + 2] = b;
        const rough = Math.round(195 + n * 40);
        imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = rough;
      }
      imgCol.data[idx + 3] = 255;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso),
    normalMap: heightBufferToNormalTexture(height, size, 1.8, maxAniso),
    roughnessMap: finalizeDataTexture(cRough, maxAniso),
  };
}

function buildCeramicTileSet(size: number, maxAniso: number): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  const cols = 12;
  const rows = 10;
  for (let y = 0; y < size; y++) {
    const ry = ((y / size) * rows) % 1;
    for (let x = 0; x < size; x++) {
      const rx = ((x / size) * cols) % 1;
      const arch = Math.sin(rx * Math.PI);
      const step = 1 - ry * 0.35;
      const n = fbm((x / size) * 12, (y / size) * 12, 3, 811);
      const hVal = arch * 0.55 + step * 0.3 + n * 0.15;
      height[y * size + x] = hVal;

      const shade = 0.78 + hVal * 0.35;
      const idx = (y * size + x) * 4;
      imgCol.data[idx] = Math.min(245, Math.round(176 * shade));
      imgCol.data[idx + 1] = Math.min(220, Math.round(84 * shade));
      imgCol.data[idx + 2] = Math.min(200, Math.round(52 * shade));
      imgCol.data[idx + 3] = 255;

      const rVal = Math.round(175 + (1 - arch) * 50);
      imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso),
    normalMap: heightBufferToNormalTexture(height, size, 2.0, maxAniso),
    roughnessMap: finalizeDataTexture(cRough, maxAniso),
  };
}

function buildMetalSet(size: number, maxAniso: number): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const brush = fbm((y / size) * 48, 0.5, 2, 919);
    for (let x = 0; x < size; x++) {
      const rib = Math.sin((x / size) * Math.PI * 32) * 0.5 + 0.5;
      height[y * size + x] = rib * 0.65 + brush * 0.2;

      const lum = Math.round(168 + rib * 28 + (brush - 0.5) * 18);
      const idx = (y * size + x) * 4;
      imgCol.data[idx] = lum - 4;
      imgCol.data[idx + 1] = lum;
      imgCol.data[idx + 2] = lum + 6;
      imgCol.data[idx + 3] = 255;

      const rVal = Math.round(82 + (1 - rib) * 55 + brush * 20);
      imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso),
    normalMap: heightBufferToNormalTexture(height, size, 1.6, maxAniso),
    roughnessMap: finalizeDataTexture(cRough, maxAniso),
  };
}

function buildWoodSet(size: number, maxAniso: number): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const plank = Math.floor((y / size) * 8);
      const seam = ((y / size) * 8) % 1 < 0.04;
      const ring = Math.sin(((y / size) * 18 + fbm((x / size) * 4, (y / size) * 12, 3, 1021) * 2.5) * Math.PI);
      const hVal = seam ? 0.15 : 0.65 + ring * 0.25;
      height[y * size + x] = hVal;

      const tint = hash2d(plank, 3, 1022) * 18;
      const idx = (y * size + x) * 4;
      const f = seam ? 0.55 : 0.85 + ring * 0.15;
      imgCol.data[idx] = Math.round((138 + tint) * f);
      imgCol.data[idx + 1] = Math.round((92 + tint * 0.6) * f);
      imgCol.data[idx + 2] = Math.round((56 + tint * 0.4) * f);
      imgCol.data[idx + 3] = 255;

      const rVal = seam ? 240 : Math.round(170 + (1 - ring) * 35);
      imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso),
    normalMap: heightBufferToNormalTexture(height, size, 1.3, maxAniso),
    roughnessMap: finalizeDataTexture(cRough, maxAniso),
  };
}

function buildGrassSet(size: number, maxAniso: number, repeat = 16): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const macro = fbm((x / size) * 6, (y / size) * 6, 4, 1201);
      const micro = fbm((x / size) * 32, (y / size) * 32, 3, 1207);
      const blade = hash2d(x, y, 1213);
      const hVal = macro * 0.4 + micro * 0.4 + blade * 0.2;
      height[y * size + x] = hVal;

      // Natural muted Brazilian meadow / soil-kissed grass (never neon cartoon green)
      const soilMix = macro < 0.34 ? (0.34 - macro) * 1.4 : 0;
      const gR = 78 + micro * 26 + blade * 10;
      const gG = 104 + micro * 28 + blade * 14;
      const gB = 56 + micro * 16;

      const idx = (y * size + x) * 4;
      imgCol.data[idx] = Math.round(gR * (1 - soilMix) + 122 * soilMix);
      imgCol.data[idx + 1] = Math.round(gG * (1 - soilMix) + 92 * soilMix);
      imgCol.data[idx + 2] = Math.round(gB * (1 - soilMix) + 64 * soilMix);
      imgCol.data[idx + 3] = 255;

      const rVal = Math.round(215 + (1 - micro) * 32);
      imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso, repeat),
    normalMap: heightBufferToNormalTexture(height, size, 1.4, maxAniso, repeat),
    roughnessMap: finalizeDataTexture(cRough, maxAniso, repeat),
  };
}

function buildStoneSet(size: number, maxAniso: number): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * 8, (y / size) * 8, 4, 1501);
      const crag = Math.abs(fbm((x / size) * 18, (y / size) * 18, 3, 1507) - 0.5) * 2;
      const hVal = n * 0.7 + crag * 0.3;
      height[y * size + x] = hVal;

      const lum = Math.round(105 + hVal * 55);
      const idx = (y * size + x) * 4;
      imgCol.data[idx] = lum;
      imgCol.data[idx + 1] = lum - 3;
      imgCol.data[idx + 2] = lum - 7;
      imgCol.data[idx + 3] = 255;

      const rVal = Math.round(210 + (1 - crag) * 35);
      imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso),
    normalMap: heightBufferToNormalTexture(height, size, 1.8, maxAniso),
    roughnessMap: finalizeDataTexture(cRough, maxAniso),
  };
}

function buildPlazaPavingSet(size: number, maxAniso: number): PbrTextureSet {
  const [cCol, ctxCol] = createCanvas(size);
  const [cRough, ctxRough] = createCanvas(size);
  const imgCol = ctxCol.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const height = new Float32Array(size * size);

  // Calçadão português inspired rhythmic stone mosaic
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 16;
      const v = (y / size) * 16;
      const wave = Math.sin(u * Math.PI * 0.5) * 1.4;
      const darkBand = Math.sin((v + wave) * Math.PI) > 0.25;
      const cobbleX = (u * 2) % 1;
      const cobbleY = (v * 2) % 1;
      const seam = cobbleX < 0.08 || cobbleY < 0.08;
      const n = hash2d(Math.floor(u * 2), Math.floor(v * 2), 1801);
      height[y * size + x] = seam ? 0.25 : 0.72 + n * 0.2;

      const base = seam ? 120 : darkBand ? 86 + n * 20 : 206 + n * 18;
      const idx = (y * size + x) * 4;
      imgCol.data[idx] = Math.round(base);
      imgCol.data[idx + 1] = Math.round(base - 2);
      imgCol.data[idx + 2] = Math.round(base - 5);
      imgCol.data[idx + 3] = 255;

      const rVal = seam ? 240 : Math.round(180 + n * 40);
      imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = rVal;
      imgRough.data[idx + 3] = 255;
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  return {
    map: finalizeColorTexture(cCol, maxAniso),
    normalMap: heightBufferToNormalTexture(height, size, 1.5, maxAniso),
    roughnessMap: finalizeDataTexture(cRough, maxAniso),
  };
}

function buildWaterNormalMap(size: number, maxAniso: number): THREE.CanvasTexture {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const ripple =
        Math.sin(u * 4 + Math.cos(v * 3)) * 0.35 +
        Math.cos(v * 6 - Math.sin(u * 2)) * 0.35 +
        fbm((x / size) * 12, (y / size) * 12, 3, 2101) * 0.3;
      height[y * size + x] = ripple * 0.5 + 0.5;
    }
  }
  return heightBufferToNormalTexture(height, size, 1.4, maxAniso, 8);
}

function buildWindowTextures(
  size: number,
  maxAniso: number
): {
  facade: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const [cMap, ctx] = createCanvas(size);
  const [cEmissive, eCtx] = createCanvas(size);
  const [cRough, rCtx] = createCanvas(size);

  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d8';
  rCtx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 4;
  const cellW = size / cols;
  const cellH = size / rows;
  const padX = cellW * 0.14;
  const padY = cellH * 0.14;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW + padX;
      const y = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 2;

      // Recessed architectural frame
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x - 2, y - 2, ww + 4, wh + 4);

      // Subtle reflective glass gradient + interior blind shadow
      const grad = ctx.createLinearGradient(x, y, x, y + wh);
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(0.55, '#334155');
      grad.addColorStop(1, '#475569');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, ww, wh);

      // Top Venetian blind / curtain detail
      if ((r + c) % 2 === 0) {
        ctx.fillStyle = 'rgba(241, 245, 249, 0.25)';
        ctx.fillRect(x + 2, y + 2, ww - 4, wh * 0.28);
      }

      // Mullion divider
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x + ww * 0.5 - 1, y, 2, wh);
      ctx.fillRect(x, y + wh * 0.5 - 1, ww, 2);

      // Glass roughness (low roughness = glossy reflection on glazing)
      rCtx.fillStyle = '#1f1f1f';
      rCtx.fillRect(x, y, ww, wh);

      // Night window illumination (varied warm tungsten, soft amber, cool office, unlit)
      const litSeed = (r * 7 + c * 13) % 6;
      if (litSeed !== 0 && litSeed !== 4) {
        eCtx.fillStyle =
          litSeed === 1
            ? '#fde68a'
            : litSeed === 2
            ? '#fcd34d'
            : litSeed === 3
            ? '#fef3c7'
            : '#bae6fd';
        eCtx.fillRect(x + 2, y + 2, ww - 4, wh - 4);
        eCtx.fillStyle = '#000000';
        eCtx.fillRect(x + ww * 0.5 - 1, y, 2, wh);
      }
    }
  }

  return {
    facade: finalizeColorTexture(cMap, maxAniso),
    emissive: finalizeColorTexture(cEmissive, maxAniso),
    roughness: finalizeDataTexture(cRough, maxAniso),
  };
}

export function createPbrTextureLibrary(
  maxAniso: number,
  quality: GraphicsQuality
): PbrTextureLibrary {
  const texSize =
    quality === 'low' ? 256 : quality === 'medium' ? 512 : 1024;
  const terrainTexSize =
    quality === 'low' ? 256 : quality === 'medium' ? 512 : quality === 'ultra' ? 1024 : 512;

  const asphalt = buildAsphaltSet(texSize, maxAniso);
  const concrete = buildConcreteSet(texSize, maxAniso);
  const stucco = buildStuccoSet(Math.min(512, texSize), maxAniso);
  const brick = buildBrickSet(Math.min(512, texSize), maxAniso);
  const ceramicTile = buildCeramicTileSet(Math.min(512, texSize), maxAniso);
  const metal = buildMetalSet(Math.min(512, texSize), maxAniso);
  const wood = buildWoodSet(Math.min(512, texSize), maxAniso);
  const grass = buildGrassSet(terrainTexSize, maxAniso, 16);
  const stone = buildStoneSet(Math.min(512, texSize), maxAniso);
  const plazaPaving = buildPlazaPavingSet(Math.min(512, texSize), maxAniso);
  const waterNormal = buildWaterNormalMap(Math.min(512, texSize), maxAniso);
  const wins = buildWindowTextures(Math.min(512, texSize), maxAniso);

  const allSets = [
    asphalt,
    concrete,
    stucco,
    brick,
    ceramicTile,
    metal,
    wood,
    grass,
    stone,
    plazaPaving,
  ];

  return {
    quality,
    asphalt,
    concrete,
    stucco,
    brick,
    ceramicTile,
    metal,
    wood,
    grass,
    stone,
    waterNormal,
    windowFacade: wins.facade,
    windowEmissive: wins.emissive,
    windowRoughness: wins.roughness,
    plazaPaving,
    dispose: () => {
      allSets.forEach((s) => {
        s.map.dispose();
        s.normalMap.dispose();
        s.roughnessMap.dispose();
      });
      waterNormal.dispose();
      wins.facade.dispose();
      wins.emissive.dispose();
      wins.roughness.dispose();
    },
  };
}

export function getPbrTextureLibrary(
  renderer: THREE.WebGLRenderer,
  quality: GraphicsQuality
): PbrTextureLibrary {
  if (cachedLibrary && cachedLibrary.quality === quality) {
    return cachedLibrary;
  }
  if (cachedLibrary) {
    cachedLibrary.dispose();
    cachedLibrary = null;
  }

  const maxAniso =
    quality === 'low' ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
  cachedLibrary = createPbrTextureLibrary(maxAniso, quality);
  return cachedLibrary;
}

export function resetPbrTexturesCache(): void {
  if (cachedLibrary) {
    cachedLibrary.dispose();
    cachedLibrary = null;
  }
}
