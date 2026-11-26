import * as THREE from 'three';
import { BUILDINGS } from '../data/buildings';
import { GRID_SIZE, TILE_SIZE, tileToWorld } from '../simulation/cityEngine';
import { GraphicsQuality, GridTile } from '../types/game';
import { PbrTextureLibrary } from './pbrTextures';
import { createPalmTreeGroup, createShrubCluster, createTropicalTreeGroup } from './vegetation';

export const PLAYABLE_HALF = (GRID_SIZE * TILE_SIZE) / 2; // 48

export function riverCenterZ(wx: number): number {
  return -78 + Math.sin(wx * 0.024) * 5.5 + Math.cos(wx * 0.011) * 3.0;
}

export function terrainHeightAt(wx: number, wz: number): number {
  const edgeX = Math.max(0, Math.abs(wx) - (PLAYABLE_HALF + 1.5));
  const edgeZPos = Math.max(0, wz - (PLAYABLE_HALF + 1.5));
  const edgeZNeg = Math.max(0, -wz - (PLAYABLE_HALF + 1.5));

  // River depression north of city (-Z)
  const rZ = riverCenterZ(wx);
  const distRiver = Math.abs(wz - rZ);
  let riverCarve = 0;
  if (distRiver < 22) {
    const t = 1 - distRiver / 22;
    const smooth = t * t * (3 - 2 * t);
    riverCarve = -2.4 * smooth;
  }

  // Smooth fade-out from playable square before rising into outer hills
  const radialOut = Math.hypot(edgeX, Math.max(edgeZPos, edgeZNeg));
  if (radialOut <= 0.01) {
    return 0;
  }

  const hillRamp = Math.min(1, Math.max(0, (radialOut - 10) / 55));
  const ridgeA = Math.sin(wx * 0.032 + 0.6) * Math.cos(wz * 0.029 - 0.4);
  const ridgeB = Math.sin(wx * 0.075 - wz * 0.055) * 0.45;
  const rawHills = Math.max(0, (ridgeA * 0.55 + 0.55 + ridgeB * 0.35) * 19.5 * hillRamp * hillRamp);

  // Keep river valley carved through outer terrain
  const riverMask = distRiver < 26 ? Math.min(1, Math.max(0, (distRiver - 16) / 10)) : 1;
  const h = rawHills * riverMask + riverCarve;

  // Blend gently into flat playable plane
  const blend = Math.min(1, radialOut / 6.0);
  return h * blend;
}

export function createContinuousTerrain(
  pbr: PbrTextureLibrary,
  quality: GraphicsQuality
): THREE.Mesh {
  const size = 420;
  const segs = quality === 'low' ? 76 : quality === 'medium' ? 112 : 144;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const grassCol = new THREE.Color('#7a9458');
  const lushCol = new THREE.Color('#5f7d45');
  const soilCol = new THREE.Color('#7c654d');
  const sandCol = new THREE.Color('#b6a27e');
  const rockCol = new THREE.Color('#6b6e70');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = pos.getZ(i);
    const y = terrainHeightAt(wx, wz);
    pos.setY(i, y);

    const rDist = Math.abs(wz - riverCenterZ(wx));
    const macro = Math.sin(wx * 0.09) * Math.cos(wz * 0.08) * 0.5 + 0.5;

    tmp.copy(grassCol).lerp(lushCol, macro * 0.65);

    if (y < -0.15) {
      // Riverbed & wet sandy bank
      const bankT = Math.min(1, Math.max(0, (-y) / 1.4));
      tmp.lerp(sandCol, 0.72).lerp(soilCol, bankT * 0.45);
    } else if (rDist < 24 && Math.abs(wz) > PLAYABLE_HALF + 2) {
      const shoreT = Math.max(0, 1 - (rDist - 15) / 9);
      tmp.lerp(sandCol, shoreT * 0.55);
    } else if (y > 4.5) {
      // Mountain rock slopes
      const rockT = Math.min(1, (y - 4.5) / 10);
      tmp.lerp(rockCol, rockT * 0.85);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: pbr.grass.map,
    normalMap: pbr.grass.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: pbr.grass.roughnessMap,
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'ContinuousNaturalTerrain';
  return mesh;
}

export function createAnimatedRiverAndLandscape(
  pbr: PbrTextureLibrary,
  quality: GraphicsQuality,
  waterTimeUniform: { value: number },
  castShadows: boolean
): THREE.Group {
  const group = new THREE.Group();

  // Meandering river ribbon
  const riverSegX = quality === 'low' ? 32 : 72;
  const riverGeo = new THREE.PlaneGeometry(420, 44, riverSegX, 8);
  riverGeo.rotateX(-Math.PI / 2);
  const rPos = riverGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const wx = rPos.getX(i);
    const localZ = rPos.getZ(i);
    rPos.setZ(i, localZ + riverCenterZ(wx));
  }
  riverGeo.computeVertexNormals();

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#185b75',
    roughness: 0.14,
    metalness: 0.06,
    clearcoat: quality === 'low' ? 0.3 : 0.92,
    clearcoatRoughness: 0.12,
    normalMap: pbr.waterNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    transparent: true,
    opacity: 0.92,
  });

  if (quality !== 'low') {
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = waterTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWaterTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed.y += sin(position.x * 0.25 + uWaterTime * 1.4) * 0.05
            + cos(position.z * 0.35 - uWaterTime * 1.1) * 0.04;`
        );
    };
    waterMat.customProgramCacheKey = () => 'river_water_waves_v1';
  }

  const riverMesh = new THREE.Mesh(riverGeo, waterMat);
  riverMesh.position.y = -0.52;
  riverMesh.receiveShadow = true;
  group.add(riverMesh);

  // Shoreline boulders along riverbank (InstancedMesh)
  const rockCount = quality === 'low' ? 36 : 72;
  const rockGeo = new THREE.DodecahedronGeometry(0.65, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    map: pbr.stone.map,
    normalMap: pbr.stone.normalMap,
    roughnessMap: pbr.stone.roughnessMap,
    color: '#8e8d87',
    roughness: 0.92,
  });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = castShadows;
  rocks.receiveShadow = true;

  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _scale = new THREE.Vector3();
  const _mat4 = new THREE.Matrix4();

  for (let i = 0; i < rockCount; i++) {
    const wx = -155 + (i / rockCount) * 310 + Math.sin(i * 4.3) * 3;
    const side = i % 2 === 0 ? 1 : -1;
    const wz = riverCenterZ(wx) + side * (16 + ((i * 7) % 5));
    const wy = terrainHeightAt(wx, wz) - 0.1;
    const sx = 0.7 + ((i * 11) % 10) * 0.12;
    const sy = 0.45 + ((i * 5) % 7) * 0.07;
    const sz = 0.65 + ((i * 13) % 9) * 0.1;

    _pos.set(wx, wy, wz);
    _euler.set((i % 5) * 0.3, (i * 1.7) % (Math.PI * 2), (i % 3) * 0.2);
    _quat.setFromEuler(_euler);
    _scale.set(sx, sy, sz);
    _mat4.compose(_pos, _quat, _scale);
    rocks.setMatrixAt(i, _mat4);
  }
  rocks.instanceMatrix.needsUpdate = true;
  rocks.computeBoundingSphere();
  group.add(rocks);

  return group;
}

export interface RoadNeighborMask {
  n: boolean; // z - 1
  s: boolean; // z + 1
  e: boolean; // x + 1
  w: boolean; // x - 1
}

export function getRoadNeighbors(tiles: GridTile[][], x: number, z: number): RoadNeighborMask {
  const isRoadAt = (ix: number, iz: number) => {
    if (ix < 0 || ix >= GRID_SIZE || iz < 0 || iz >= GRID_SIZE) return false;
    const b = tiles[ix][iz].building;
    return Boolean(b && BUILDINGS[b.type].isRoad);
  };
  return {
    n: isRoadAt(x, z - 1),
    s: isRoadAt(x, z + 1),
    e: isRoadAt(x + 1, z),
    w: isRoadAt(x - 1, z),
  };
}

export function createConnectedRoadTileGroup(
  type: 'road' | 'avenue',
  x: number,
  z: number,
  neighbors: RoadNeighborMask,
  nightIntensity: number,
  infraBudget: number,
  pbr: PbrTextureLibrary,
  castShadows: boolean
): THREE.Group {
  const group = new THREE.Group();
  const isAve = type === 'avenue';
  const roadW = isAve ? 2.72 : 2.22;
  const halfTile = TILE_SIZE / 2; // 2.0
  const halfRoad = roadW / 2;
  const armLen = halfTile - halfRoad;
  const armCenter = halfRoad + armLen / 2;
  const seed = x * 31 + z * 17;

  // Materials using shared PBR textures
  const asphaltTint =
    infraBudget < 75 ? '#8d9299' : isAve ? '#b7bcc4' : '#c4c9d0';
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: pbr.asphalt.map,
    normalMap: pbr.asphalt.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: pbr.asphalt.roughnessMap,
    color: asphaltTint,
    roughness: 0.88,
    metalness: 0.04,
  });

  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: pbr.concrete.map,
    normalMap: pbr.concrete.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: pbr.concrete.roughnessMap,
    color: '#d2d6dc',
    roughness: 0.86,
    metalness: 0.02,
  });

  const curbMat = new THREE.MeshStandardMaterial({
    color: '#9ca3af',
    roughness: 0.82,
    metalness: 0.04,
  });

  const whitePaintMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const yellowPaintMat = new THREE.MeshStandardMaterial({
    color: '#d9a426',
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  // 1. Full-tile sidewalk slab (flush seamless perimeter)
  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.08, TILE_SIZE), sidewalkMat);
  sidewalk.position.y = 0.04;
  sidewalk.receiveShadow = true;
  group.add(sidewalk);

  // 2. Roadbed asphalt (recessed slightly below sidewalk top at y = 0.08)
  const asphaltY = 0.083;
  const centerAsphalt = new THREE.Mesh(
    new THREE.BoxGeometry(roadW, 0.02, roadW),
    asphaltMat
  );
  centerAsphalt.position.y = asphaltY;
  centerAsphalt.receiveShadow = true;
  group.add(centerAsphalt);

  const deg =
    (neighbors.n ? 1 : 0) +
    (neighbors.s ? 1 : 0) +
    (neighbors.e ? 1 : 0) +
    (neighbors.w ? 1 : 0);

  // Extend arms cleanly to tile boundaries
  if (neighbors.n) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.02, armLen + 0.02), asphaltMat);
    arm.position.set(0, asphaltY, -armCenter);
    arm.receiveShadow = true;
    group.add(arm);
  }
  if (neighbors.s) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.02, armLen + 0.02), asphaltMat);
    arm.position.set(0, asphaltY, armCenter);
    arm.receiveShadow = true;
    group.add(arm);
  }
  if (neighbors.e) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen + 0.02, 0.02, roadW), asphaltMat);
    arm.position.set(armCenter, asphaltY, 0);
    arm.receiveShadow = true;
    group.add(arm);
  }
  if (neighbors.w) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen + 0.02, 0.02, roadW), asphaltMat);
    arm.position.set(-armCenter, asphaltY, 0);
    arm.receiveShadow = true;
    group.add(arm);
  }

  // Cul-de-sac circular turning apron on dead-ends / isolated road tiles
  if (deg <= 1) {
    const cul = new THREE.Mesh(
      new THREE.CylinderGeometry(halfRoad * 1.16, halfRoad * 1.16, 0.022, 16),
      asphaltMat
    );
    cul.position.y = asphaltY + 0.001;
    cul.receiveShadow = true;
    group.add(cul);
  }

  // 3. Raised Curbs (Guias / Meio-fio) along non-road sides
  const curbH = 0.055;
  const curbT = 0.1;
  const curbY = 0.08 + curbH / 2;

  const addCurbSegment = (cx: number, cz: number, lenX: number, lenZ: number) => {
    const c = new THREE.Mesh(new THREE.BoxGeometry(lenX, curbH, lenZ), curbMat);
    c.position.set(cx, curbY, cz);
    c.castShadow = castShadows;
    c.receiveShadow = true;
    group.add(c);
  };

  if (!neighbors.n) addCurbSegment(0, -halfRoad - curbT / 2, roadW + curbT * 2, curbT);
  else {
    addCurbSegment(-halfRoad - curbT / 2, -armCenter, curbT, armLen);
    addCurbSegment(halfRoad + curbT / 2, -armCenter, curbT, armLen);
  }

  if (!neighbors.s) addCurbSegment(0, halfRoad + curbT / 2, roadW + curbT * 2, curbT);
  else {
    addCurbSegment(-halfRoad - curbT / 2, armCenter, curbT, armLen);
    addCurbSegment(halfRoad + curbT / 2, armCenter, curbT, armLen);
  }

  if (!neighbors.w) addCurbSegment(-halfRoad - curbT / 2, 0, curbT, roadW + curbT * 2);
  else {
    addCurbSegment(-armCenter, -halfRoad - curbT / 2, armLen, curbT);
    addCurbSegment(-armCenter, halfRoad + curbT / 2, armLen, curbT);
  }

  if (!neighbors.e) addCurbSegment(halfRoad + curbT / 2, 0, curbT, roadW + curbT * 2);
  else {
    addCurbSegment(armCenter, -halfRoad - curbT / 2, armLen, curbT);
    addCurbSegment(armCenter, halfRoad + curbT / 2, armLen, curbT);
  }

  // 4. Road Markings & Crosswalks
  const markY = asphaltY + 0.015;
  const addDashStrip = (cx: number, cz: number, sx: number, sz: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.008, sz), mat);
    m.position.set(cx, markY, cz);
    group.add(m);
  };

  const isStraightNS = neighbors.n && neighbors.s && !neighbors.e && !neighbors.w;
  const isStraightEW = neighbors.e && neighbors.w && !neighbors.n && !neighbors.s;

  if (isStraightNS || isStraightEW) {
    const alongZ = isStraightNS;
    const stripeMat = isAve ? yellowPaintMat : whitePaintMat;
    if (isAve) {
      // Double solid yellow center line or boulevard median
      if ((x + z) % 2 === 0) {
        const median = new THREE.Mesh(
          new THREE.BoxGeometry(alongZ ? 0.34 : 2.1, 0.11, alongZ ? 2.1 : 0.34),
          curbMat
        );
        median.position.y = asphaltY + 0.06;
        median.castShadow = castShadows;
        group.add(median);

        const planter = new THREE.Mesh(
          new THREE.BoxGeometry(alongZ ? 0.24 : 1.9, 0.06, alongZ ? 1.9 : 0.24),
          new THREE.MeshStandardMaterial({ color: '#4c3828', roughness: 0.95 })
        );
        planter.position.y = asphaltY + 0.12;
        group.add(planter);

        const palm = createPalmTreeGroup(0.62);
        palm.position.set(0, asphaltY + 0.13, 0);
        group.add(palm);
      } else {
        for (const offset of [-0.07, 0.07]) {
          addDashStrip(
            alongZ ? offset : 0,
            alongZ ? 0 : offset,
            alongZ ? 0.05 : TILE_SIZE * 0.92,
            alongZ ? TILE_SIZE * 0.92 : 0.05,
            stripeMat
          );
        }
      }
    } else {
      // Dashed centerline
      for (const d of [-1.2, 0, 1.2]) {
        addDashStrip(
          alongZ ? 0 : d,
          alongZ ? d : 0,
          alongZ ? 0.06 : 0.55,
          alongZ ? 0.55 : 0.06,
          stripeMat
        );
      }
    }
  } else if (deg >= 3) {
    // Zebra crosswalks (faixa de pedestre) on connected intersection arms
    const zebraDirs: [boolean, number, number, boolean][] = [
      [neighbors.n, 0, -halfRoad - 0.28, true],
      [neighbors.s, 0, halfRoad + 0.28, true],
      [neighbors.w, -halfRoad - 0.28, 0, false],
      [neighbors.e, halfRoad + 0.28, 0, false],
    ];
    for (const [active, cx, cz, horiz] of zebraDirs) {
      if (!active) continue;
      for (let i = -2; i <= 2; i++) {
        const off = i * 0.34;
        addDashStrip(
          cx + (horiz ? off : 0),
          cz + (horiz ? 0 : off),
          horiz ? 0.16 : 0.42,
          horiz ? 0.42 : 0.16,
          whitePaintMat
        );
      }
    }

    // Roundabout centerpiece on 4-way avenues
    if (isAve && deg === 4) {
      const island = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.72, 0.14, 16),
        curbMat
      );
      island.position.y = asphaltY + 0.07;
      island.castShadow = castShadows;
      island.receiveShadow = true;
      group.add(island);

      const turf = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.56, 0.04, 16),
        new THREE.MeshStandardMaterial({ color: '#4d7339', roughness: 0.9 })
      );
      turf.position.y = asphaltY + 0.15;
      group.add(turf);

      const tree = createTropicalTreeGroup('ornamental', 0.65);
      tree.position.y = asphaltY + 0.16;
      group.add(tree);
    }
  }

  // 5. Storm drains (bueiros) on curb corners
  const drainMat = new THREE.MeshStandardMaterial({
    color: '#2b3036',
    roughness: 0.55,
    metalness: 0.65,
  });
  const drain = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.16), drainMat);
  drain.position.set(halfRoad - 0.18, asphaltY + 0.012, -halfRoad + 0.18);
  group.add(drain);

  // 6. Curved-arm Streetlamps (high-detail)
  const poleMat = new THREE.MeshStandardMaterial({
    color: '#2d3748',
    roughness: 0.36,
    metalness: 0.78,
  });
  const lampEmit = nightIntensity > 0.18 ? 1.85 : 0.1;
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: lampEmit,
    roughness: 0.2,
  });

  const cornerPositions: [number, number][] =
    isAve
      ? [
          [1.68, 1.68],
          [-1.68, -1.68],
        ]
      : [[1.62, 1.62]];

  for (const [lx, lz] of cornerPositions) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 1.68, 7), poleMat);
    pole.position.set(lx, 0.08 + 0.84, lz);
    pole.castShadow = castShadows;
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), poleMat);
    const dirSign = lx > 0 ? -1 : 1;
    arm.position.set(lx + dirSign * 0.14, 1.72, lz);
    arm.rotation.z = dirSign * -0.18;
    group.add(arm);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.12), lampHeadMat);
    bulb.position.set(lx + dirSign * 0.25, 1.7, lz);
    group.add(bulb);
  }

  // 7. Traffic Lights on 3-way & 4-way intersections
  if (deg >= 3) {
    const signalPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.048, 1.5, 6), poleMat);
    signalPole.position.set(-1.58, 0.83, 1.58);
    signalPole.castShadow = castShadows;
    group.add(signalPole);

    const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.14), poleMat);
    headBox.position.set(-1.58, 1.5, 1.58);
    group.add(headBox);

    const lights: [number, string][] = [
      [1.6, '#ef4444'],
      [1.5, '#f59e0b'],
      [1.4, '#22c55e'],
    ];
    for (const [ly, lcol] of lights) {
      const l = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 6, 6),
        new THREE.MeshStandardMaterial({
          color: lcol,
          emissive: lcol,
          emissiveIntensity: 0.9,
        })
      );
      l.position.set(-1.51, ly, 1.58);
      group.add(l);
    }
  }

  // 8. Bus Stop Shelter on straight avenues (deterministic)
  if (isAve && isStraightEW && seed % 3 === 0) {
    const shelter = new THREE.Group();
    shelter.position.set(0, 0.08, -1.68);
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.12, 0.26),
      new THREE.MeshStandardMaterial({ color: '#8a5a36', roughness: 0.75 })
    );
    bench.position.set(0, 0.2, 0);
    shelter.add(bench);

    const backGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.72, 0.04),
      new THREE.MeshPhysicalMaterial({
        color: '#93c5fd',
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.55,
      })
    );
    backGlass.position.set(0, 0.42, -0.14);
    shelter.add(backGlass);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.06, 0.55),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4, metalness: 0.5 })
    );
    roof.position.set(0, 0.82, 0.06);
    roof.castShadow = castShadows;
    shelter.add(roof);
    group.add(shelter);
  }

  // 9. Sidewalk planter shrub on calm straight road corners
  if (!isAve && isStraightNS && seed % 4 === 0) {
    const shrub = createShrubCluster(0.7, true);
    shrub.position.set(-1.62, 0.08, -1.1);
    group.add(shrub);
  }

  return group;
}

export interface ContextualOverlayRig {
  group: THREE.Group;
  update: (
    tiles: GridTile[][],
    mode: string,
    showGrid: boolean,
    selectedTile: { x: number; z: number } | null,
    movingFromTile: { x: number; z: number } | null,
    colorFn: (tile: GridTile) => string
  ) => void;
  dispose: () => void;
}

export function createContextualOverlayRig(): ContextualOverlayRig {
  const group = new THREE.Group();
  const count = GRID_SIZE * GRID_SIZE;

  const tileGeo = new THREE.PlaneGeometry(TILE_SIZE - 0.06, TILE_SIZE - 0.06);
  tileGeo.rotateX(-Math.PI / 2);
  const tileMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const overlayInstances = new THREE.InstancedMesh(tileGeo, tileMat, count);
  overlayInstances.position.y = 0.026;
  overlayInstances.visible = false;

  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3(1, 1, 1);
  const _mat4 = new THREE.Matrix4();
  const _col = new THREE.Color();

  let idx = 0;
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const w = tileToWorld(x, z);
      _pos.set(w.wx, 0, w.wz);
      _mat4.compose(_pos, _quat, _scale);
      overlayInstances.setMatrixAt(idx, _mat4);
      overlayInstances.setColorAt(idx, _col.set('#4d7c3f'));
      idx++;
    }
  }
  overlayInstances.instanceMatrix.needsUpdate = true;
  if (overlayInstances.instanceColor) overlayInstances.instanceColor.needsUpdate = true;
  overlayInstances.computeBoundingSphere();

  const gridHelper = new THREE.GridHelper(GRID_SIZE * TILE_SIZE, GRID_SIZE, '#cbd5e1', '#94a3b8');
  gridHelper.position.y = 0.032;
  const gridMat = gridHelper.material as THREE.Material;
  gridMat.transparent = true;
  gridMat.opacity = 0.24;
  gridMat.depthWrite = false;
  gridHelper.visible = false;

  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.02, 4),
    new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.rotation.z = Math.PI / 4;
  selectionRing.position.y = 0.055;
  selectionRing.visible = false;

  group.add(overlayInstances, gridHelper, selectionRing);

  const update: ContextualOverlayRig['update'] = (
    tiles,
    mode,
    showGrid,
    selectedTile,
    movingFromTile,
    colorFn
  ) => {
    const isHeatmap = mode !== 'normal';
    gridHelper.visible = showGrid || isHeatmap;
    overlayInstances.visible = isHeatmap || showGrid;

    let i = 0;
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const tile = tiles[x][z];
        if (isHeatmap) {
          _col.set(colorFn(tile));
        } else if (tile.ownership === 'occupied_conflict') {
          _col.set('#d97706');
        } else if (tile.plannedDistrictId) {
          _col.set('#10b981');
        } else if (tile.ownership === 'municipal') {
          _col.set('#38bdf8');
        } else if (tile.ownership === 'private') {
          _col.set('#a78bfa');
        } else {
          _col.set('#64748b');
        }
        overlayInstances.setColorAt(i, _col);
        i++;
      }
    }
    if (overlayInstances.instanceColor) overlayInstances.instanceColor.needsUpdate = true;
    tileMat.opacity = isHeatmap ? 0.56 : 0.16;

    const ringTile = movingFromTile ?? selectedTile;
    if (ringTile) {
      const w = tileToWorld(ringTile.x, ringTile.z);
      selectionRing.position.set(w.wx, 0.055, w.wz);
      (selectionRing.material as THREE.MeshBasicMaterial).color.set(
        movingFromTile ? '#38bdf8' : '#fbbf24'
      );
      selectionRing.visible = true;
    } else {
      selectionRing.visible = false;
    }
  };

  const dispose = () => {
    tileGeo.dispose();
    tileMat.dispose();
    gridHelper.geometry.dispose();
    gridMat.dispose();
    selectionRing.geometry.dispose();
    (selectionRing.material as THREE.Material).dispose();
  };

  return { group, update, dispose };
}
