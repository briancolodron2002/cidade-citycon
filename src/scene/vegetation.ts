import * as THREE from 'three';
import { GraphicsQuality } from '../types/game';

export type TreeSpecies =
  | 'palm'
  | 'ipe_yellow'
  | 'ipe_purple'
  | 'broadleaf'
  | 'ornamental';

export interface WindUniform {
  value: number;
}

function attachWindSway(
  mat: THREE.MeshStandardMaterial,
  windUniform: WindUniform,
  amplitude = 0.09,
  heightStart = 0.6
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wMask = clamp((position.y - ${heightStart.toFixed(2)}) * 0.65, 0.0, 1.0);
        #ifdef USE_INSTANCING
          vec4 wPos = instanceMatrix * vec4(position, 1.0);
          float phase = wPos.x * 0.27 + wPos.z * 0.31;
        #else
          float phase = position.x * 0.4 + position.z * 0.4;
        #endif
        transformed.x += sin(uWindTime * 1.65 + phase) * ${amplitude.toFixed(3)} * wMask;
        transformed.z += cos(uWindTime * 1.25 + phase * 1.3) * ${(amplitude * 0.7).toFixed(3)} * wMask;`
      );
  };
  mat.customProgramCacheKey = () => `wind_sway_${amplitude.toFixed(3)}_${heightStart.toFixed(2)}`;
}

export function createPalmTreeGroup(heightScale = 1.0): THREE.Group {
  const g = new THREE.Group();
  const h = 2.0 * heightScale;

  // Slightly curved segmented trunk
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#7c6f64',
    roughness: 0.92,
    metalness: 0.02,
  });
  const segments = 5;
  const segH = h / segments;
  for (let i = 0; i < segments; i++) {
    const rBot = (0.11 - i * 0.012) * heightScale;
    const rTop = (0.1 - i * 0.012) * heightScale;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.04, 7), trunkMat);
    const lean = Math.sin((i / segments) * 1.1) * 0.08 * heightScale;
    seg.position.set(lean, segH * (i + 0.5), 0);
    seg.rotation.z = -0.04 * (i / segments);
    seg.castShadow = true;
    seg.receiveShadow = true;
    g.add(seg);
  }

  // Green crownshaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085 * heightScale, 0.075 * heightScale, 0.34 * heightScale, 7),
    new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.75 })
  );
  shaft.position.set(0.07 * heightScale, h + 0.1 * heightScale, 0);
  g.add(shaft);

  // Arching palm fronds
  const frondMat = new THREE.MeshStandardMaterial({
    color: '#3f6e2b',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const frondCount = 7;
  const frondGeo = new THREE.ConeGeometry(0.18 * heightScale, 1.05 * heightScale, 4);
  frondGeo.scale(1, 1, 0.18);
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.position.set(0.07 * heightScale, h + 0.24 * heightScale, 0);
    frondPivot.rotation.y = angle;

    const frond = new THREE.Mesh(frondGeo, frondMat);
    frond.rotation.z = -Math.PI / 2.6 - (i % 2) * 0.14;
    frond.position.set(0.46 * heightScale, 0.05 * heightScale, 0);
    frond.castShadow = true;
    frondPivot.add(frond);
    g.add(frondPivot);
  }

  return g;
}

export function createTropicalTreeGroup(
  species: TreeSpecies,
  scale = 1.0
): THREE.Group {
  if (species === 'palm') {
    return createPalmTreeGroup(scale);
  }

  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: species === 'ornamental' ? '#6b5b4f' : '#5c4636',
    roughness: 0.94,
  });

  const trunkH = (species === 'ornamental' ? 0.65 : 0.95) * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065 * scale, 0.115 * scale, trunkH, 7),
    trunkMat
  );
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // 2 secondary branches for natural silhouette
  const branchGeo = new THREE.CylinderGeometry(0.03 * scale, 0.05 * scale, 0.45 * scale, 5);
  for (let b = 0; b < 2; b++) {
    const br = new THREE.Mesh(branchGeo, trunkMat);
    br.position.set((b === 0 ? -0.11 : 0.11) * scale, trunkH * 0.9, (b === 0 ? 0.06 : -0.06) * scale);
    br.rotation.z = b === 0 ? 0.55 : -0.52;
    br.rotation.x = b === 0 ? 0.25 : -0.25;
    g.add(br);
  }

  const palette: Record<Exclude<TreeSpecies, 'palm'>, [string, string, string]> = {
    ipe_yellow: ['#ca9a1c', '#d4a62a', '#6a7d39'],
    ipe_purple: ['#7e3f7e', '#924c8f', '#5b6f38'],
    broadleaf: ['#3f6632', '#4a743b', '#335728'],
    ornamental: ['#4f793f', '#608c4c', '#3d6331'],
  };
  const colors = palette[species];

  // Layered multi-cluster canopy (never a single sphere on a stick)
  const clusters: [number, number, number, number, string][] = [
    [0, trunkH + 0.36 * scale, 0, 0.42 * scale, colors[0]],
    [-0.22 * scale, trunkH + 0.25 * scale, 0.14 * scale, 0.31 * scale, colors[1]],
    [0.23 * scale, trunkH + 0.28 * scale, -0.1 * scale, 0.32 * scale, colors[0]],
    [0.04 * scale, trunkH + 0.22 * scale, -0.22 * scale, 0.28 * scale, colors[2]],
    [-0.08 * scale, trunkH + 0.52 * scale, 0.04 * scale, 0.26 * scale, colors[1]],
  ];

  for (const [cx, cy, cz, cr, col] of clusters) {
    const lobe = new THREE.Mesh(
      new THREE.IcosahedronGeometry(cr, 1),
      new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.86,
        metalness: 0.02,
      })
    );
    lobe.position.set(cx, cy, cz);
    lobe.scale.set(1.12, 0.84, 1.06);
    lobe.castShadow = true;
    lobe.receiveShadow = true;
    g.add(lobe);
  }

  return g;
}

export function createShrubCluster(scale = 1.0, flowering = false): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: '#3b612d', roughness: 0.88 });
  const lightMat = new THREE.MeshStandardMaterial({ color: '#4d773b', roughness: 0.85 });

  const parts: [number, number, number, number, THREE.Material][] = [
    [0, 0.14 * scale, 0, 0.18 * scale, baseMat],
    [-0.14 * scale, 0.11 * scale, 0.08 * scale, 0.13 * scale, lightMat],
    [0.13 * scale, 0.11 * scale, -0.07 * scale, 0.14 * scale, baseMat],
  ];
  for (const [x, y, z, r, mat] of parts) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
    m.position.set(x, y, z);
    m.scale.set(1.2, 0.78, 1.15);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }

  if (flowering) {
    const flowerMat = new THREE.MeshStandardMaterial({ color: '#db5b75', roughness: 0.7 });
    const fGeo = new THREE.SphereGeometry(0.035 * scale, 5, 5);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(fGeo, flowerMat);
      f.position.set(((i % 2) - 0.5) * 0.2 * scale, 0.22 * scale, (i < 2 ? 0.09 : -0.09) * scale);
      g.add(f);
    }
  }
  return g;
}

export function createFlowerBed(width = 1.2, depth = 0.5): THREE.Group {
  const g = new THREE.Group();
  const border = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.08, depth),
    new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.9 })
  );
  border.position.y = 0.04;
  g.add(border);

  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.1, 0.06, depth - 0.1),
    new THREE.MeshStandardMaterial({ color: '#4b3629', roughness: 0.96 })
  );
  soil.position.y = 0.06;
  g.add(soil);

  const colors = ['#d97706', '#be185d', '#eab308', '#a855f7'];
  const count = Math.max(4, Math.floor(width * 5));
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count - 0.5;
    const tuft = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.075, 0),
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.78 })
    );
    tuft.position.set(t * (width - 0.18), 0.11, ((i % 2) - 0.5) * (depth * 0.4));
    g.add(tuft);
  }
  return g;
}

export interface ForestTreeInstance {
  wx: number;
  wz: number;
  wy: number;
  scale: number;
  yaw: number;
  species: 'broadleaf' | 'ipe_yellow' | 'ipe_purple' | 'palm';
}

export function buildWildForestInstances(
  trees: ForestTreeInstance[],
  quality: GraphicsQuality,
  windUniform: WindUniform,
  castShadows: boolean
): THREE.Group {
  const group = new THREE.Group();
  if (trees.length === 0) return group;

  const broadleafTrees = trees.filter((t) => t.species !== 'palm');
  const palmTrees = trees.filter((t) => t.species === 'palm');
  const useWind = quality === 'high' || quality === 'ultra';

  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _scale = new THREE.Vector3();
  const _mat4 = new THREE.Matrix4();
  const _color = new THREE.Color();

  if (broadleafTrees.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.14, 1.05, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4636', roughness: 0.94 });

    const crownLowerGeo = new THREE.IcosahedronGeometry(0.56, 1);
    crownLowerGeo.scale(1.18, 0.78, 1.12);
    const crownUpperGeo = new THREE.IcosahedronGeometry(0.42, 1);
    crownUpperGeo.scale(1.08, 0.85, 1.06);

    const crownMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.86,
      metalness: 0.02,
    });
    if (useWind) {
      attachWindSway(crownMat, windUniform, 0.08, 0.2);
    }

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, broadleafTrees.length);
    const crownLow = new THREE.InstancedMesh(crownLowerGeo, crownMat, broadleafTrees.length);
    const crownTop = new THREE.InstancedMesh(crownUpperGeo, crownMat, broadleafTrees.length);

    trunks.castShadow = castShadows;
    trunks.receiveShadow = true;
    crownLow.castShadow = castShadows;
    crownLow.receiveShadow = true;
    crownTop.castShadow = castShadows;
    crownTop.receiveShadow = true;

    broadleafTrees.forEach((t, i) => {
      const s = t.scale;
      _euler.set(0, t.yaw, 0);
      _quat.setFromEuler(_euler);

      _pos.set(t.wx, t.wy + 0.52 * s, t.wz);
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      trunks.setMatrixAt(i, _mat4);

      _pos.set(t.wx, t.wy + 1.18 * s, t.wz);
      _mat4.compose(_pos, _quat, _scale);
      crownLow.setMatrixAt(i, _mat4);

      _pos.set(t.wx + Math.cos(t.yaw) * 0.12 * s, t.wy + 1.56 * s, t.wz + Math.sin(t.yaw) * 0.12 * s);
      _mat4.compose(_pos, _quat, _scale);
      crownTop.setMatrixAt(i, _mat4);

      if (t.species === 'ipe_yellow') {
        _color.set('#c99a1e');
        crownLow.setColorAt(i, _color);
        _color.set('#deb02c');
        crownTop.setColorAt(i, _color);
      } else if (t.species === 'ipe_purple') {
        _color.set('#7b3d7a');
        crownLow.setColorAt(i, _color);
        _color.set('#964e93');
        crownTop.setColorAt(i, _color);
      } else {
        const hue = 0.25 + ((i * 13) % 7) * 0.008;
        const sat = 0.34 + ((i * 7) % 5) * 0.03;
        const light = 0.26 + ((i * 11) % 5) * 0.025;
        _color.setHSL(hue, sat, light);
        crownLow.setColorAt(i, _color);
        _color.setHSL(hue, sat, light + 0.04);
        crownTop.setColorAt(i, _color);
      }
    });

    trunks.instanceMatrix.needsUpdate = true;
    crownLow.instanceMatrix.needsUpdate = true;
    crownTop.instanceMatrix.needsUpdate = true;
    if (crownLow.instanceColor) crownLow.instanceColor.needsUpdate = true;
    if (crownTop.instanceColor) crownTop.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crownLow.computeBoundingSphere();
    crownTop.computeBoundingSphere();
    group.add(trunks, crownLow, crownTop);
  }

  if (palmTrees.length > 0) {
    const palmTrunkGeo = new THREE.CylinderGeometry(0.065, 0.11, 2.0, 6);
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: '#786b60', roughness: 0.92 });
    const palmCrownGeo = new THREE.ConeGeometry(0.85, 0.55, 6);
    palmCrownGeo.rotateX(Math.PI);
    const palmCrownMat = new THREE.MeshStandardMaterial({ color: '#426f2d', roughness: 0.82 });
    if (useWind) {
      attachWindSway(palmCrownMat, windUniform, 0.11, -0.2);
    }

    const pTrunks = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmTrees.length);
    const pCrowns = new THREE.InstancedMesh(palmCrownGeo, palmCrownMat, palmTrees.length);
    pTrunks.castShadow = castShadows;
    pCrowns.castShadow = castShadows;

    palmTrees.forEach((t, i) => {
      const s = t.scale;
      _euler.set(0.04, t.yaw, 0.03);
      _quat.setFromEuler(_euler);
      _pos.set(t.wx, t.wy + 1.0 * s, t.wz);
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      pTrunks.setMatrixAt(i, _mat4);

      _euler.set(0, t.yaw, 0);
      _quat.setFromEuler(_euler);
      _pos.set(t.wx + 0.06 * s, t.wy + 2.05 * s, t.wz + 0.04 * s);
      _mat4.compose(_pos, _quat, _scale);
      pCrowns.setMatrixAt(i, _mat4);
    });

    pTrunks.instanceMatrix.needsUpdate = true;
    pCrowns.instanceMatrix.needsUpdate = true;
    pTrunks.computeBoundingSphere();
    pCrowns.computeBoundingSphere();
    group.add(pTrunks, pCrowns);
  }

  return group;
}
