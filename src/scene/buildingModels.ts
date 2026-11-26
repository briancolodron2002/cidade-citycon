import * as THREE from 'three';
import { BuildingTypeId } from '../types/game';
import { gltfAssetPipeline } from './assetPipeline';
import { PbrTextureLibrary, PbrTextureSet } from './pbrTextures';
import { createFlowerBed, createPalmTreeGroup, createShrubCluster, createTropicalTreeGroup } from './vegetation';

export interface BuildingBuildOptions {
  type: BuildingTypeId;
  level: 1 | 2 | 3;
  nightIntensity: number;
  tileX?: number;
  tileZ?: number;
  condition?: number;
  pollutionScore?: number;
  castShadows?: boolean;
}

const signTextureCache = new Map<string, THREE.CanvasTexture>();

function getSignTexture(label: string, bg: string, fg = '#ffffff'): THREE.CanvasTexture {
  const key = `${label}_${bg}_${fg}`;
  const existing = signTextureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = fg;
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  signTextureCache.set(key, tex);
  return tex;
}

export function disposeBuildingSignCache(): void {
  signTextureCache.forEach((tex) => tex.dispose());
  signTextureCache.clear();
}

function makePbrMat(
  set: PbrTextureSet,
  tint: string,
  roughness = 0.8,
  metalness = 0.05,
  normalScale = 0.75
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: tint,
    map: set.map,
    normalMap: set.normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: set.roughnessMap,
    roughness,
    metalness,
  });
}

function addPitchedRoof(
  group: THREE.Group,
  w: number,
  d: number,
  h: number,
  yBase: number,
  mat: THREE.Material,
  ridgeMat: THREE.Material
): void {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, h);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -d / 2);

  const roof = new THREE.Mesh(geo, mat);
  roof.position.y = yBase;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, d + 0.08), ridgeMat);
  ridge.position.y = yBase + h + 0.02;
  group.add(ridge);
}

export function createRealisticBuildingGroup(
  opts: BuildingBuildOptions,
  pbr: PbrTextureLibrary
): THREE.Group {
  const {
    type,
    level,
    nightIntensity,
    tileX = 0,
    tileZ = 0,
    condition = 100,
    pollutionScore = 0,
    castShadows = true,
  } = opts;

  // Allow custom drop-in GLB models if placed in public/assets/models/buildings/ & registered
  const gltfClone = gltfAssetPipeline.getCachedClone(`building_${type}`);
  if (gltfClone) {
    return gltfClone.scene;
  }

  const group = new THREE.Group();
  const seed = Math.abs(tileX * 37 + tileZ * 53 + type.length * 13);

  // Subtle infrastructure/pollution weathering tint (never linked to crime)
  const wearFactor =
    Math.max(0, (75 - condition) / 100) * 0.22 + Math.max(0, (pollutionScore - 35) / 100) * 0.16;
  const applyWear = (hex: string) => {
    if (wearFactor <= 0.01) return hex;
    const c = new THREE.Color(hex);
    c.lerp(new THREE.Color('#6b6862'), Math.min(0.32, wearFactor));
    return `#${c.getHexString()}`;
  };

  const stdMat = (color: string, roughness = 0.78, metalness = 0.06) =>
    new THREE.MeshStandardMaterial({ color: applyWear(color), roughness, metalness });

  const windowMat = (tint: string, roughness = 0.45, metalness = 0.2) =>
    new THREE.MeshStandardMaterial({
      color: applyWear(tint),
      map: pbr.windowFacade,
      roughnessMap: pbr.windowRoughness,
      emissive: new THREE.Color('#fde68a'),
      emissiveMap: pbr.windowEmissive,
      emissiveIntensity: nightIntensity * 1.3,
      roughness,
      metalness,
    });

  const concreteLotMat = makePbrMat(pbr.concrete, applyWear('#c6cad0'), 0.88, 0.04, 0.5);
  const stuccoMat = (tint: string) => makePbrMat(pbr.stucco, applyWear(tint), 0.86, 0.02, 0.55);
  const brickMat = (tint = '#d8c5b8') => makePbrMat(pbr.brick, applyWear(tint), 0.88, 0.02, 0.8);
  const tileRoofMat = (tint = '#e5cfc2') =>
    makePbrMat(pbr.ceramicTile, applyWear(tint), 0.76, 0.04, 0.9);
  const metalMat = (tint = '#cbd5e1') => makePbrMat(pbr.metal, applyWear(tint), 0.46, 0.65, 0.65);

  // Lot base slab (for non-road buildings; flush at y=0..0.1)
  if (type !== 'road' && type !== 'avenue') {
    const lotPad = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.1, 3.86), concreteLotMat);
    lotPad.position.y = 0.05;
    lotPad.receiveShadow = true;
    group.add(lotPad);
  }

  switch (type) {
    case 'road':
    case 'avenue': {
      // Fallback preview for build dock thumbnails & placement ghost
      const isAve = type === 'avenue';
      const sw = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.08, 3.9), concreteLotMat);
      sw.position.y = 0.04;
      group.add(sw);
      const roadBed = new THREE.Mesh(
        new THREE.BoxGeometry(isAve ? 2.72 : 2.22, 0.03, 3.9),
        makePbrMat(pbr.asphalt, '#b4bac2', 0.88, 0.04, 0.7)
      );
      roadBed.position.y = 0.082;
      group.add(roadBed);
      if (isAve) {
        const palm = createPalmTreeGroup(0.68);
        palm.position.set(0, 0.1, 0);
        group.add(palm);
      }
      break;
    }

    case 'power_grid': {
      const gravel = new THREE.Mesh(
        new THREE.BoxGeometry(3.45, 0.04, 3.45),
        makePbrMat(pbr.stone, '#8e9094', 0.94, 0.02, 0.9)
      );
      gravel.position.y = 0.12;
      group.add(gravel);

      // Perimeter chain-link style fence posts & rails
      const fenceMat = stdMat('#475569', 0.4, 0.75);
      for (const fx of [-1.68, 1.68]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 3.38), fenceMat);
        rail.position.set(fx, 0.38, 0);
        group.add(rail);
      }
      const backRail = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.55, 0.05), fenceMat);
      backRail.position.set(0, 0.38, -1.68);
      group.add(backRail);

      // Heavy transformers + cooling fins + ceramic bushings
      for (let i = -1; i <= 1; i += 2) {
        const tx = i * 0.82;
        const unit = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 1.0 + level * 0.22, 1.05),
          metalMat('#7b8794')
        );
        unit.position.set(tx, 0.64 + level * 0.11, -0.42);
        group.add(unit);

        for (let b = -0.25; b <= 0.26; b += 0.25) {
          const bushing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.09, 0.48, 8),
            stdMat('#d97706', 0.32, 0.25)
          );
          bushing.position.set(tx + b, 1.35 + level * 0.22, -0.42);
          group.add(bushing);
        }
      }

      // Steel transmission pylon
      const pylonH = 2.6 + level * 0.55;
      const pylon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.34, pylonH, 4),
        stdMat('#94a3b8', 0.35, 0.85)
      );
      pylon.position.set(0, 0.14 + pylonH / 2, -1.05);
      group.add(pylon);
      const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.12), stdMat('#94a3b8', 0.35, 0.85));
      crossArm.position.set(0, 0.14 + pylonH - 0.45, -1.05);
      group.add(crossArm);

      // Control shed
      const shed = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.85, 0.92), stuccoMat('#cbd5e1'));
      shed.position.set(0, 0.55, 0.98);
      group.add(shed);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.24, 0.05),
        new THREE.MeshStandardMaterial({ map: getSignTexture('ENERGIA', '#b45309'), roughness: 0.4 })
      );
      sign.position.set(0, 0.78, 1.46);
      group.add(sign);
      break;
    }

    case 'sanitation': {
      const lab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 2.3), stuccoMat('#e0f2fe'));
      lab.position.set(-0.98, 0.68, -0.2);
      group.add(lab);

      const labWindows = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.52, 1.9), windowMat('#bae6fd'));
      labWindows.position.set(-0.98, 0.78, -0.2);
      group.add(labWindows);

      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.24, 0.05),
        new THREE.MeshStandardMaterial({ map: getSignTexture('ÁGUA & SANEAMENTO', '#0369a1'), roughness: 0.4 })
      );
      sign.position.set(-0.98, 1.12, 0.96);
      group.add(sign);

      // Twin clarifier pools with rotating steel walkways
      for (let i = 0; i < 2; i++) {
        const tz = i === 0 ? -0.82 : 0.82;
        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.76, 0.8, 0.58 + level * 0.12, 20),
          concreteLotMat
        );
        rim.position.set(0.78, 0.39 + level * 0.06, tz);
        group.add(rim);

        const waterDisk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.66, 0.66, 0.08, 20),
          new THREE.MeshPhysicalMaterial({
            color: '#0c7fa6',
            roughness: 0.12,
            metalness: 0.08,
            clearcoat: 0.92,
          })
        );
        waterDisk.position.set(0.78, 0.68 + level * 0.12, tz);
        group.add(waterDisk);

        const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.14), metalMat('#94a3b8'));
        bridge.position.set(0.78, 0.75 + level * 0.12, tz);
        bridge.rotation.y = i * 0.8;
        group.add(bridge);
      }
      break;
    }

    case 'house_popular':
    case 'house_medium': {
      const isMed = type === 'house_medium';
      const wallColors = isMed
        ? ['#f3efe6', '#e6ded2', '#dde5ea', '#ede2d1']
        : ['#edd8c4', '#e8dfd1', '#dfd3c3', '#e2d7ca'];
      const wallCol = wallColors[seed % wallColors.length];
      const roofCol = seed % 2 === 0 ? '#c96f4b' : '#b2593b';

      // Front yard lawn
      const lawn = new THREE.Mesh(
        new THREE.BoxGeometry(3.45, 0.04, 3.45),
        new THREE.MeshStandardMaterial({ color: '#587c41', roughness: 0.94 })
      );
      lawn.position.y = 0.12;
      lawn.receiveShadow = true;
      group.add(lawn);

      // Low Brazilian street-front muro + portão
      const wallFenceMat = stuccoMat('#dcd6cc');
      const gateMat = metalMat('#374151');
      const muroL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.12), wallFenceMat);
      muroL.position.set(-1.15, 0.33, 1.68);
      group.add(muroL);
      const muroR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.12), wallFenceMat);
      muroR.position.set(1.15, 0.33, 1.68);
      group.add(muroR);
      const gate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.4, 0.06), gateMat);
      gate.position.set(0, 0.32, 1.68);
      group.add(gate);

      const stories = level;
      const bodyW = isMed ? 2.25 : 2.05;
      const bodyD = isMed ? 2.0 : 1.78;
      const bodyH = (isMed ? 1.05 : 0.82) * (1 + (stories - 1) * 0.55);

      const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), stuccoMat(wallCol));
      body.position.set(isMed ? -0.25 : 0, 0.14 + bodyH / 2, -0.15);
      group.add(body);

      // Recessed window band
      const winBand = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW + 0.04, bodyH * 0.58, bodyD + 0.04),
        windowMat('#ffffff')
      );
      winBand.position.set(isMed ? -0.25 : 0, 0.14 + bodyH * 0.52, -0.15);
      group.add(winBand);

      // Pitched ceramic tile roof with eaves
      const roofPos = new THREE.Group();
      roofPos.position.x = isMed ? -0.25 : 0;
      roofPos.position.z = -0.15;
      addPitchedRoof(
        roofPos,
        bodyW + 0.36,
        bodyD + 0.34,
        isMed ? 0.68 : 0.56,
        0.14 + bodyH,
        tileRoofMat(roofCol),
        stdMat('#7c2d12', 0.82)
      );
      group.add(roofPos);

      // Front varanda / porch overhang + columns
      const porchRoof = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.08, 0.52),
        tileRoofMat(roofCol)
      );
      porchRoof.position.set(isMed ? -0.25 : 0, 0.72, bodyD / 2 + 0.12);
      group.add(porchRoof);

      // Iconic Brazilian blue/grey water tank (caixa d'água) on back corner
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.15, 0.24, 10),
        stdMat('#1d4ed8', 0.35, 0.1)
      );
      tank.position.set((isMed ? -0.25 : 0) + bodyW * 0.28, 0.14 + bodyH + 0.28, -bodyD * 0.32);
      group.add(tank);

      if (isMed) {
        // Covered garage & driveway
        const garage = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 1.55), stuccoMat('#e2e8f0'));
        garage.position.set(1.18, 0.53, 0.05);
        group.add(garage);
        const garageDoor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.56, 0.05), metalMat('#94a3b8'));
        garageDoor.position.set(1.18, 0.42, 0.84);
        group.add(garageDoor);
      }

      // Yard ornamental tree or flowerbed
      if (seed % 3 !== 0) {
        const tree = createTropicalTreeGroup(seed % 2 === 0 ? 'ornamental' : 'ipe_yellow', 0.58);
        tree.position.set(isMed ? -1.32 : 1.25, 0.14, 1.1);
        group.add(tree);
      } else {
        const fb = createFlowerBed(0.95, 0.35);
        fb.position.set(0.85, 0.14, 1.15);
        group.add(fb);
      }
      break;
    }

    case 'condo':
    case 'residential_tower': {
      const isTower = type === 'residential_tower';
      const facadeColors = isTower
        ? ['#e2e5ea', '#d6dde5', '#e4ded5']
        : ['#eadcc8', '#e2e8f0', '#dcd4ca'];
      const tint = facadeColors[seed % facadeColors.length];

      // Landscaped podium + guardhouse (portaria)
      const podium = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.48, 3.0),
        makePbrMat(pbr.stone, '#9ca3af', 0.8, 0.05)
      );
      podium.position.set(0, 0.34, -0.1);
      group.add(podium);

      const portaria = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.52, 0.55), stuccoMat('#475569'));
      portaria.position.set(-0.75, 0.36, 1.52);
      group.add(portaria);

      const h = (isTower ? 4.4 : 2.35) + (level - 1) * (isTower ? 1.55 : 0.9);
      const w = isTower ? 2.45 : 2.75;
      const d = isTower ? 2.35 : 2.05;

      const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), windowMat(tint, 0.36, 0.25));
      core.position.set(0, 0.58 + h / 2, -0.1);
      group.add(core);

      // Rhythmic projecting balcony slabs (sacadas) every floor
      const floors = Math.floor(h / 0.62);
      const slabMat = stuccoMat('#f1f5f9');
      const railMat = new THREE.MeshPhysicalMaterial({
        color: '#64748b',
        roughness: 0.18,
        metalness: 0.35,
        transparent: true,
        opacity: 0.65,
      });
      for (let f = 1; f <= floors; f++) {
        const fy = 0.58 + f * 0.58;
        if (fy >= 0.58 + h - 0.2) break;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 0.08, d + 0.22), slabMat);
        slab.position.set(0, fy, -0.1);
        group.add(slab);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.16, 0.04), railMat);
        rail.position.set(0, fy + 0.12, -0.1 + d / 2 + 0.1);
        group.add(rail);
      }

      // Rooftop mechanical crown, AC units & aviation light
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.18, d + 0.16), stdMat('#475569', 0.5, 0.4));
      parapet.position.set(0, 0.58 + h + 0.09, -0.1);
      group.add(parapet);

      const penthouse = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 0.48, d * 0.48), concreteLotMat);
      penthouse.position.set(0, 0.58 + h + 0.42, -0.1);
      group.add(penthouse);

      if (isTower) {
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 8, 8),
          new THREE.MeshStandardMaterial({
            color: '#ef4444',
            emissive: '#ef4444',
            emissiveIntensity: nightIntensity > 0.15 ? 2.2 : 0.4,
          })
        );
        beacon.position.set(0, 0.58 + h + 0.78, -0.1);
        group.add(beacon);
      }

      const palm = createPalmTreeGroup(0.75);
      palm.position.set(1.42, 0.1, 1.42);
      group.add(palm);
      break;
    }

    case 'bakery':
    case 'market':
    case 'restaurant':
    case 'shop': {
      const h = (type === 'shop' ? 2.0 : type === 'market' ? 1.45 : 1.2) + (level - 1) * 0.6;
      const cfg: Record<
        'bakery' | 'market' | 'restaurant' | 'shop',
        { wall: string; accent: string; label: string }
      > = {
        bakery: { wall: '#f3e3cc', accent: '#be185d', label: 'PADARIA' },
        market: { wall: '#dce8f5', accent: '#1d4ed8', label: 'MERCADO' },
        restaurant: { wall: '#efe2dc', accent: '#b91c1c', label: 'BISTRÔ' },
        shop: { wall: '#e2e6f3', accent: '#4338ca', label: 'GALERIA' },
      };
      const c = cfg[type];

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.85, h, 2.55), windowMat(c.wall, 0.42, 0.18));
      body.position.set(0, 0.1 + h / 2, -0.15);
      group.add(body);

      // Ground-floor illuminated shopfront glass
      const vitrine = new THREE.Mesh(
        new THREE.BoxGeometry(2.45, 0.72, 0.08),
        new THREE.MeshStandardMaterial({
          color: '#fef3c7',
          emissive: '#fcd34d',
          emissiveIntensity: nightIntensity > 0.15 ? 1.15 : 0.25,
          roughness: 0.18,
          metalness: 0.35,
        })
      );
      vitrine.position.set(0, 0.48, 1.13);
      group.add(vitrine);

      // Sloped fabric awning
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(2.65, 0.12, 0.68),
        stdMat(c.accent, 0.72, 0.08)
      );
      awning.position.set(0, 0.94, 1.42);
      awning.rotation.x = 0.26;
      group.add(awning);

      // Backlit fascia sign
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.42, 0.12),
        new THREE.MeshStandardMaterial({
          map: getSignTexture(c.label, c.accent),
          emissive: '#ffffff',
          emissiveMap: getSignTexture(c.label, c.accent),
          emissiveIntensity: nightIntensity > 0.15 ? 0.65 : 0.08,
          roughness: 0.35,
        })
      );
      signMesh.position.set(0, 0.1 + h + 0.22, 1.02);
      group.add(signMesh);

      // Sidewalk patio tables for restaurant/bakery
      if (type === 'restaurant' || type === 'bakery') {
        for (const tx of [-0.75, 0.75]) {
          const table = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 10), stdMat('#f8fafc', 0.5));
          table.position.set(tx, 0.36, 1.56);
          group.add(table);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 6), metalMat('#475569'));
          leg.position.set(tx, 0.22, 1.56);
          group.add(leg);
        }
      }

      // Rooftop HVAC compressor unit
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.32, 0.55), metalMat('#94a3b8'));
      hvac.position.set(-0.65, 0.1 + h + 0.16, -0.65);
      group.add(hvac);
      break;
    }

    case 'shopping_mall': {
      const h = 2.45 + (level - 1) * 0.75;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(3.5, h, 3.35),
        windowMat('#e6e3f0', 0.32, 0.32)
      );
      body.position.y = 0.1 + h / 2;
      group.add(body);

      // Architectural rib fins
      const finMat = metalMat('#64748b');
      for (let fx = -1.35; fx <= 1.36; fx += 0.45) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 3.44), finMat);
        fin.position.set(fx, 0.1 + h / 2, 0);
        group.add(fin);
      }

      // Illuminated skylight glass atrium dome
      const atrium = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.28, 0.75, 14),
        new THREE.MeshPhysicalMaterial({
          color: '#38bdf8',
          emissive: '#7dd3fc',
          emissiveIntensity: nightIntensity * 0.6,
          roughness: 0.12,
          metalness: 0.15,
          clearcoat: 1,
        })
      );
      atrium.position.y = 0.1 + h + 0.36;
      group.add(atrium);

      const portal = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 1.15, 0.32),
        new THREE.MeshStandardMaterial({
          map: getSignTexture('SHOPPING', '#5b21b6'),
          emissive: '#c4b5fd',
          emissiveIntensity: nightIntensity * 0.4,
          roughness: 0.35,
        })
      );
      portal.position.set(0, 0.68, 1.72);
      group.add(portal);
      break;
    }

    case 'small_factory':
    case 'warehouse':
    case 'logistics_center':
    case 'heavy_industry': {
      const isHeavy = type === 'heavy_industry';
      const isLog = type === 'logistics_center';
      const h = (isHeavy ? 2.0 : isLog ? 1.65 : 1.28) + (level - 1) * 0.42;
      const claddingTint = isHeavy ? '#918881' : isLog ? '#d9a45b' : '#b2aba4';

      // Brick wainscot + corrugated metal hall
      const lowerBrick = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.46, 2.74), brickMat('#c4b4a8'));
      lowerBrick.position.set(0, 0.33, -0.15);
      group.add(lowerBrick);

      const hall = new THREE.Mesh(
        new THREE.BoxGeometry(3.22, h - 0.35, 2.7),
        metalMat(claddingTint)
      );
      hall.position.set(0, 0.56 + (h - 0.35) / 2, -0.15);
      group.add(hall);

      // Sawtooth industrial roof bays
      for (let i = -1; i <= 1; i++) {
        const bay = new THREE.Group();
        bay.position.set(i * 1.0, 0, -0.15);
        addPitchedRoof(
          bay,
          0.98,
          2.68,
          0.48,
          0.21 + h,
          metalMat('#57534e'),
          stdMat('#334155')
        );
        group.add(bay);
      }

      // Loading dock apron + roll-up doors
      const dock = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 0.48), concreteLotMat);
      dock.position.set(0, 0.46, 1.38);
      group.add(dock);
      for (const dx of [-0.72, 0, 0.72]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.06), metalMat('#475569'));
        door.position.set(dx, 0.42, 1.64);
        group.add(door);
      }

      // Parked cargo container / trailer at logistics or warehouse
      if (isLog || type === 'warehouse') {
        const trailer = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.42, 0.4),
          stdMat(seed % 2 === 0 ? '#1d4ed8' : '#b45309', 0.5, 0.3)
        );
        trailer.position.set(-0.95, 0.35, 1.72);
        group.add(trailer);
      }

      // Smokestacks with orange aviation bands
      if (type === 'small_factory' || isHeavy) {
        const stackCount = isHeavy ? 2 : 1;
        const stackH = 2.4 + (isHeavy ? 1.1 : 0);
        for (let s = 0; s < stackCount; s++) {
          const sx = -1.05 + s * 0.85;
          const stack = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.25, stackH, 12),
            metalMat('#78716c')
          );
          stack.position.set(sx, 0.1 + stackH / 2, -1.15);
          group.add(stack);

          const band = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.18, 0.22, 12),
            stdMat('#ea580c', 0.45, 0.2)
          );
          band.position.set(sx, stackH - 0.12, -1.15);
          group.add(band);
        }
      }
      break;
    }

    case 'city_hall': {
      // Monumental travertine plinth & civic steps
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(3.48, 0.28, 3.25),
        makePbrMat(pbr.stone, '#e2e8f0', 0.75, 0.05)
      );
      plinth.position.y = 0.24;
      group.add(plinth);

      const wingH = 1.62 + level * 0.32;
      const mainWing = new THREE.Mesh(
        new THREE.BoxGeometry(3.05, wingH, 2.35),
        windowMat('#f8fafc', 0.48, 0.15)
      );
      mainWing.position.set(0, 0.38 + wingH / 2, -0.15);
      group.add(mainWing);

      // Classical portico columns
      const colMat = stuccoMat('#f8fafc');
      for (let c = -1.1; c <= 1.11; c += 0.55) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 1.55, 10), colMat);
        col.position.set(c, 1.16, 1.22);
        group.add(col);
      }

      // Portico pediment
      const pedGroup = new THREE.Group();
      pedGroup.position.set(0, 0, 1.05);
      addPitchedRoof(pedGroup, 2.75, 0.62, 0.55, 1.94, stdMat('#047857', 0.45, 0.35), stdMat('#065f46'));
      group.add(pedGroup);

      // Civic copper/emerald dome & finial
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.76, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        stdMat('#059669', 0.32, 0.55)
      );
      dome.position.set(0, 0.38 + wingH, -0.15);
      group.add(dome);

      // Flagpole in front
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.45, 6), metalMat('#e2e8f0'));
      pole.position.set(1.45, 0.82, 1.52);
      group.add(pole);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.03), stdMat('#16a34a', 0.7));
      flag.position.set(1.66, 1.4, 1.52);
      group.add(flag);
      break;
    }

    case 'school':
    case 'vocational_center': {
      const isVoc = type === 'vocational_center';
      const h = (isVoc ? 1.8 : 1.32) + (level - 1) * 0.42;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(3.15, h, 2.15),
        windowMat(isVoc ? '#e0f2fe' : '#f8f0d8', 0.52, 0.14)
      );
      body.position.set(0, 0.1 + h / 2, -0.35);
      group.add(body);

      addPitchedRoof(
        group,
        3.28,
        2.3,
        0.48,
        0.1 + h,
        isVoc ? metalMat('#0284c7') : tileRoofMat('#be5a3b'),
        stdMat('#334155')
      );
      // Shift roof to match body z = -0.35
      group.children[group.children.length - 1].position.z = -0.35;
      group.children[group.children.length - 2].position.z = -0.35;

      // Multi-sport schoolyard court (quadra poliesportiva)
      const court = new THREE.Mesh(
        new THREE.BoxGeometry(2.75, 0.04, 1.05),
        stdMat('#1d4ed8', 0.86, 0.02)
      );
      court.position.set(0, 0.12, 1.24);
      group.add(court);
      const courtLines = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.01, 0.8),
        stdMat('#f8fafc', 0.8)
      );
      courtLines.position.set(0, 0.145, 1.24);
      group.add(courtLines);
      break;
    }

    case 'health_post':
    case 'hospital': {
      const isHosp = type === 'hospital';
      const h = (isHosp ? 2.85 : 1.18) + (level - 1) * (isHosp ? 0.85 : 0.38);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(isHosp ? 3.2 : 2.65, h, isHosp ? 2.65 : 2.15),
        windowMat('#f8fafc', 0.34, 0.18)
      );
      body.position.set(0, 0.1 + h / 2, -0.1);
      group.add(body);

      // Red cross roof emblem
      const crossMat = new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#ef4444',
        emissiveIntensity: nightIntensity * 0.45,
        roughness: 0.35,
      });
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.28), crossMat);
      crossH.position.set(0, 0.1 + h + 0.08, -0.1);
      group.add(crossH);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.95), crossMat);
      crossV.position.set(0, 0.1 + h + 0.08, -0.1);
      group.add(crossV);

      // Ambulance canopy bay
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.72), stdMat('#dc2626', 0.45, 0.2));
      canopy.position.set(0, 0.8, isHosp ? 1.52 : 1.28);
      group.add(canopy);

      if (isHosp) {
        const helipad = new THREE.Mesh(
          new THREE.CylinderGeometry(0.68, 0.68, 0.04, 16),
          stdMat('#334155', 0.75)
        );
        helipad.position.set(-0.9, 0.1 + h + 0.03, -0.6);
        group.add(helipad);
      }
      break;
    }

    case 'police_station':
    case 'fire_station': {
      const isFire = type === 'fire_station';
      const h = 1.42 + (level - 1) * 0.42;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.95, h, 2.45),
        windowMat(isFire ? '#f5e4e2' : '#e2ebf7', 0.44, 0.22)
      );
      body.position.set(0, 0.1 + h / 2, -0.12);
      group.add(body);

      const band = new THREE.Mesh(
        new THREE.BoxGeometry(3.06, 0.24, 2.55),
        stdMat(isFire ? '#b91c1c' : '#1d4ed8', 0.35, 0.38)
      );
      band.position.set(0, 0.1 + h + 0.12, -0.12);
      group.add(band);

      // Garage bays
      for (const gx of [-0.7, 0.7]) {
        const bay = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 0.76, 0.08),
          metalMat(isFire ? '#dc2626' : '#334155')
        );
        bay.position.set(gx, 0.48, 1.12);
        group.add(bay);
      }

      if (isFire) {
        // Hose drying tower
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.65, h + 1.1, 0.65), stuccoMat('#e5e7eb'));
        tower.position.set(-1.05, 0.1 + (h + 1.1) / 2, -0.85);
        group.add(tower);
      }

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.18, 0.26, 10),
        new THREE.MeshStandardMaterial({
          color: isFire ? '#ef4444' : '#3b82f6',
          emissive: isFire ? '#ef4444' : '#3b82f6',
          emissiveIntensity: 1.25,
          roughness: 0.2,
        })
      );
      beacon.position.set(0, 0.1 + h + 0.35, 0.85);
      group.add(beacon);
      break;
    }

    case 'plaza':
    case 'park': {
      const isPark = type === 'park';
      const groundMat = isPark
        ? makePbrMat(pbr.grass, '#7b9c57', 0.94, 0, 0.5)
        : makePbrMat(pbr.plazaPaving, '#eae7e1', 0.84, 0.02, 0.7);

      const ground = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.05, 3.68), groundMat);
      ground.position.y = 0.12;
      ground.receiveShadow = true;
      group.add(ground);

      // Central stone fountain
      const basin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.82, 0.26, 18),
        makePbrMat(pbr.stone, '#cbd5e1', 0.72, 0.05)
      );
      basin.position.y = 0.26;
      group.add(basin);

      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.6, 0.1, 18),
        new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.1, clearcoat: 1 })
      );
      water.position.y = 0.38;
      group.add(water);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 0.45, 10), concreteLotMat);
      spire.position.y = 0.54;
      group.add(spire);

      // Diverse trees (ipê, palm, broadleaf) instead of spheres
      const speciesList: ('ipe_yellow' | 'ipe_purple' | 'palm' | 'broadleaf')[] = isPark
        ? ['broadleaf', 'ipe_yellow', 'palm', 'ipe_purple']
        : ['palm', 'ipe_yellow', 'palm', 'ipe_purple'];
      const treePos: [number, number][] = [
        [-1.25, -1.25],
        [1.25, -1.25],
        [-1.25, 1.25],
        [1.25, 1.25],
      ];
      treePos.forEach(([tx, tz], i) => {
        const tree = createTropicalTreeGroup(speciesList[i % speciesList.length], isPark ? 0.92 : 0.78);
        tree.position.set(tx, 0.14, tz);
        group.add(tree);
      });

      // Park benches
      const woodMat = makePbrMat(pbr.wood, '#b48358', 0.8, 0.02);
      for (const bz of [-1.05, 1.05]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.24), woodMat);
        bench.position.set(0, 0.21, bz);
        group.add(bench);
      }
      break;
    }

    case 'sports_center': {
      const pitch = new THREE.Mesh(
        new THREE.BoxGeometry(3.25, 0.05, 2.0),
        stdMat('#2d6a3e', 0.88, 0.02)
      );
      pitch.position.set(0, 0.12, 0.52);
      group.add(pitch);

      const gym = new THREE.Mesh(
        new THREE.BoxGeometry(3.1, 1.28 + level * 0.28, 1.15),
        windowMat('#d1fae5', 0.38, 0.22)
      );
      gym.position.set(0, 0.74 + level * 0.14, -1.02);
      group.add(gym);

      // Curved barrel-vault gymnasium roof
      const vault = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.62, 3.16, 12, 1, false, 0, Math.PI),
        metalMat('#0f766e')
      );
      vault.rotation.z = Math.PI / 2;
      vault.rotation.y = Math.PI / 2;
      vault.position.set(0, 1.36 + level * 0.28, -1.02);
      group.add(vault);
      break;
    }

    case 'stadium': {
      const pitch = new THREE.Mesh(
        new THREE.BoxGeometry(2.35, 0.06, 1.68),
        stdMat('#226b39', 0.88, 0.02)
      );
      pitch.position.y = 0.13;
      group.add(pitch);

      const stand = new THREE.Mesh(
        new THREE.TorusGeometry(1.48, 0.42, 10, 24),
        concreteLotMat
      );
      stand.rotation.x = Math.PI / 2;
      stand.scale.set(1.16, 0.94, 1.62);
      stand.position.y = 0.54;
      group.add(stand);

      const roofRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.58, 0.22, 6, 24),
        metalMat('#f1f5f9')
      );
      roofRing.rotation.x = Math.PI / 2;
      roofRing.scale.set(1.15, 0.94, 0.6);
      roofRing.position.y = 1.24;
      group.add(roofRing);

      // 4 Floodlight towers
      for (const sx of [-1.52, 1.52]) {
        for (const sz of [-1.42, 1.42]) {
          const tower = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.1, 2.45, 7),
            metalMat('#475569')
          );
          tower.position.set(sx, 1.32, sz);
          group.add(tower);

          const head = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.24, 0.14),
            new THREE.MeshStandardMaterial({
              color: '#ffffff',
              emissive: '#fef08a',
              emissiveIntensity: nightIntensity > 0.15 ? 2.2 : 0.25,
            })
          );
          head.position.set(sx, 2.55, sz);
          head.lookAt(0, 0.2, 0);
          group.add(head);
        }
      }
      break;
    }
  }

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = castShadows;
      obj.receiveShadow = true;
    }
  });

  return group;
}
