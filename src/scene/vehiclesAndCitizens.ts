import * as THREE from 'three';
import { CitizenAgent, CitizenRoutine, VehicleAgent } from '../types/game';
import { gltfAssetPipeline } from './assetPipeline';

export type VehicleVisualArchetype =
  | 'hatch'
  | 'sedan'
  | 'suv'
  | 'motorcycle'
  | 'bus'
  | 'truck'
  | 'police'
  | 'ambulance'
  | 'municipal';

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function resolveVehicleArchetype(veh: VehicleAgent): VehicleVisualArchetype {
  const h = hashStr(veh.id);
  if (veh.kind === 'bus') return 'bus';
  if (veh.kind === 'truck') {
    const r = h % 10;
    if (r === 0) return 'ambulance';
    if (r === 1) return 'municipal';
    return 'truck';
  }
  const r = h % 14;
  if (r === 0) return 'police';
  if (r <= 2) return 'motorcycle';
  if (r <= 6) return 'hatch';
  if (r <= 9) return 'suv';
  return 'sedan';
}

export interface VehicleRig {
  group: THREE.Group;
  archetype: VehicleVisualArchetype;
  headlights: THREE.MeshStandardMaterial[];
  taillights: THREE.MeshStandardMaterial[];
  emergencyLights: THREE.MeshStandardMaterial[];
  wheels: THREE.Object3D[];
}

export function createRealisticVehicleRig(veh: VehicleAgent, castShadows: boolean): VehicleRig {
  const archetype = resolveVehicleArchetype(veh);
  const group = new THREE.Group();
  const headlights: THREE.MeshStandardMaterial[] = [];
  const taillights: THREE.MeshStandardMaterial[] = [];
  const emergencyLights: THREE.MeshStandardMaterial[] = [];
  const wheels: THREE.Object3D[] = [];

  const gltfClone = gltfAssetPipeline.getCachedClone(`vehicle_${archetype}`);
  if (gltfClone) {
    group.add(gltfClone.scene);
    group.userData.vehicleId = veh.id;
    return { group, archetype, headlights, taillights, emergencyLights, wheels };
  }

  const paintColor =
    archetype === 'police'
      ? '#1e3a8a'
      : archetype === 'ambulance'
      ? '#f8fafc'
      : archetype === 'municipal'
      ? '#d97706'
      : archetype === 'bus'
      ? '#0369a1'
      : veh.color;

  const paintMat = new THREE.MeshStandardMaterial({
    color: paintColor,
    roughness: 0.28,
    metalness: 0.55,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.1,
    metalness: 0.25,
    clearcoat: 0.9,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.72, metalness: 0.2 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.85 });

  const hlMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  headlights.push(hlMat);

  const tlMat = new THREE.MeshStandardMaterial({
    color: '#991b1b',
    emissive: '#ef4444',
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  taillights.push(tlMat);

  const addWheel = (wx: number, wy: number, wz: number, radius: number, width: number) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 12), tireMat);
    tire.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.01, 10),
      rimMat
    );
    rim.rotation.x = Math.PI / 2;
    wGroup.add(tire, rim);
    group.add(wGroup);
    wheels.push(wGroup);
  };

  if (archetype === 'motorcycle') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.14), paintMat);
    frame.position.y = 0.2;
    group.add(frame);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.13), trimMat);
    seat.position.set(-0.06, 0.3, 0);
    group.add(seat);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.32), trimMat);
    handle.position.set(0.18, 0.36, 0);
    group.add(handle);

    // Helmeted rider silhouette
    const riderBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.28, 0.2),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 })
    );
    riderBody.position.set(-0.04, 0.44, 0);
    riderBody.rotation.z = -0.18;
    group.add(riderBody);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25 })
    );
    helmet.position.set(0.02, 0.62, 0);
    group.add(helmet);

    addWheel(-0.24, 0.13, 0, 0.13, 0.07);
    addWheel(0.24, 0.13, 0, 0.13, 0.07);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.08), hlMat);
    hl.position.set(0.27, 0.3, 0);
    group.add(hl);
  } else if (archetype === 'bus') {
    const len = 1.72;
    const wid = 0.62;
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, 0.58, wid), paintMat);
    body.position.y = 0.43;
    group.add(body);

    const windowBand = new THREE.Mesh(new THREE.BoxGeometry(len - 0.06, 0.24, wid + 0.01), glassMat);
    windowBand.position.y = 0.52;
    group.add(windowBand);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(len + 0.01, 0.08, wid + 0.015),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.45 })
    );
    stripe.position.y = 0.32;
    group.add(stripe);

    // Rooftop AC pods
    for (const ax of [-0.36, 0.32]) {
      const ac = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.09, 0.38),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
      );
      ac.position.set(ax, 0.76, 0);
      group.add(ac);
    }

    for (const wx of [-0.54, 0.54]) {
      for (const wz of [-wid * 0.48, wid * 0.48]) {
        addWheel(wx, 0.14, wz, 0.14, 0.09);
      }
    }
    for (const hz of [-0.21, 0.21]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.1), hlMat);
      hl.position.set(len / 2 + 0.01, 0.25, hz);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.1), tlMat);
      tl.position.set(-len / 2 - 0.01, 0.28, hz);
      group.add(tl);
    }
  } else if (archetype === 'truck' || archetype === 'ambulance' || archetype === 'municipal') {
    const isAmb = archetype === 'ambulance';
    const isMun = archetype === 'municipal';
    const len = isAmb ? 1.24 : 1.48;
    const wid = 0.58;

    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.66, isAmb ? 0.48 : 0.58, wid),
      isAmb
        ? paintMat
        : isMun
        ? new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 })
        : new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 })
    );
    cargo.position.set(-len * 0.16, isAmb ? 0.4 : 0.46, 0);
    group.add(cargo);

    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.34, 0.44, wid - 0.04),
      isAmb ? paintMat : new THREE.MeshStandardMaterial({ color: veh.color, roughness: 0.35, metalness: 0.45 })
    );
    cab.position.set(len * 0.33, 0.36, 0);
    group.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, wid - 0.07), glassMat);
    windshield.position.set(len * 0.44, 0.45, 0);
    group.add(windshield);

    if (isAmb) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(len * 0.67, 0.09, wid + 0.015),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 })
      );
      stripe.position.set(-len * 0.16, 0.38, 0);
      group.add(stripe);

      const beaconMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 1.4,
      });
      emergencyLights.push(beaconMat);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.32), beaconMat);
      bar.position.set(len * 0.32, 0.61, 0);
      group.add(bar);
    } else if (isMun) {
      const beaconMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#f59e0b',
        emissiveIntensity: 1.1,
      });
      emergencyLights.push(beaconMat);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.07, 8), beaconMat);
      bar.position.set(len * 0.32, 0.61, 0);
      group.add(bar);
    }

    for (const wx of [-len * 0.34, len * 0.34]) {
      for (const wz of [-wid * 0.48, wid * 0.48]) {
        addWheel(wx, 0.13, wz, 0.13, 0.085);
      }
    }
    for (const hz of [-0.19, 0.19]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.09), hlMat);
      hl.position.set(len * 0.5, 0.22, hz);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.09), tlMat);
      tl.position.set(-len * 0.49, 0.22, hz);
      group.add(tl);
    }
  } else {
    // Hatch / Sedan / SUV / Police Car
    const isSuv = archetype === 'suv';
    const isHatch = archetype === 'hatch';
    const isPolice = archetype === 'police';
    const len = isHatch ? 0.92 : isSuv ? 1.08 : 1.06;
    const wid = isSuv ? 0.54 : 0.5;
    const bodyH = isSuv ? 0.28 : 0.22;

    // Lower body + bumpers
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(len, bodyH, wid), paintMat);
    chassis.position.y = 0.12 + bodyH / 2;
    group.add(chassis);

    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, wid - 0.02), trimMat);
    bumperF.position.set(len / 2 + 0.01, 0.16, 0);
    group.add(bumperF);
    const bumperR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, wid - 0.02), trimMat);
    bumperR.position.set(-len / 2 - 0.01, 0.16, 0);
    group.add(bumperR);

    // Sculpted upper cabin
    const cabLen = isHatch ? 0.56 : isSuv ? 0.64 : 0.52;
    const cabOffset = isHatch ? -0.1 : isSuv ? -0.06 : -0.04;
    const cabH = isSuv ? 0.22 : 0.19;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabLen, cabH, wid - 0.06), paintMat);
    cabin.position.set(cabOffset, 0.12 + bodyH + cabH / 2 - 0.01, 0);
    group.add(cabin);

    const glazing = new THREE.Mesh(
      new THREE.BoxGeometry(cabLen + 0.02, cabH * 0.72, wid - 0.04),
      glassMat
    );
    glazing.position.set(cabOffset, 0.12 + bodyH + cabH * 0.45, 0);
    group.add(glazing);

    if (isPolice) {
      const doorWhite = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, bodyH * 0.85, wid + 0.01),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 })
      );
      doorWhite.position.set(-0.04, 0.12 + bodyH / 2, 0);
      group.add(doorWhite);

      const blueMat = new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#3b82f6',
        emissiveIntensity: 1.5,
      });
      const redMat = new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#ef4444',
        emissiveIntensity: 1.5,
      });
      emergencyLights.push(blueMat, redMat);
      const barB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.16), blueMat);
      barB.position.set(cabOffset, 0.12 + bodyH + cabH + 0.03, -0.09);
      const barR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.16), redMat);
      barR.position.set(cabOffset, 0.12 + bodyH + cabH + 0.03, 0.09);
      group.add(barB, barR);
    }

    const wRadius = isSuv ? 0.115 : 0.1;
    for (const wx of [-len * 0.31, len * 0.31]) {
      for (const wz of [-wid * 0.49, wid * 0.49]) {
        addWheel(wx, wRadius, wz, wRadius, 0.07);
      }
    }
    for (const hz of [-wid * 0.32, wid * 0.32]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, 0.085), hlMat);
      hl.position.set(len / 2 + 0.015, 0.22, hz);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, 0.085), tlMat);
      tl.position.set(-len / 2 - 0.015, 0.23, hz);
      group.add(tl);
    }
  }

  // Invisible hit proxy for easy click/follow
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.85, 0.85),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = 0.42;
  hitProxy.userData.vehicleId = veh.id;
  group.add(hitProxy);

  group.userData.vehicleId = veh.id;
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && (obj as THREE.Mesh).material !== hitProxy.material) {
      obj.castShadow = castShadows;
      obj.receiveShadow = false;
    }
  });

  return { group, archetype, headlights, taillights, emergencyLights, wheels };
}

export interface CitizenRig {
  lod: THREE.LOD;
  mixer: THREE.AnimationMixer | null;
  leftLegPivot: THREE.Group | null;
  rightLegPivot: THREE.Group | null;
  leftArmPivot: THREE.Group | null;
  rightArmPivot: THREE.Group | null;
  torsoGroup: THREE.Group | null;
  placard: THREE.Object3D | null;
  phase: number;
}

const SKIN_TONES = ['#f2cbb0', '#e0ac84', '#c68652', '#8d5524', '#63371a'];
const PANTS_COLORS = ['#1e293b', '#334155', '#3f3f46', '#1e3a5f', '#44403c'];
const HAIR_COLORS = ['#18181b', '#3f2a1d', '#6b4423', '#a1a1aa'];

export function createRealisticCitizenRig(
  cit: CitizenAgent,
  castShadows: boolean
): CitizenRig {
  const h = hashStr(cit.id);
  const skin = SKIN_TONES[h % SKIN_TONES.length];
  const pants = PANTS_COLORS[(h >> 2) % PANTS_COLORS.length];
  const hairCol = HAIR_COLORS[(h >> 4) % HAIR_COLORS.length];

  const lod = new THREE.LOD();
  lod.userData.citizenId = cit.id;

  const gltfClone = gltfAssetPipeline.getCachedClone('character_citizen');
  if (gltfClone) {
    let mixer: THREE.AnimationMixer | null = null;
    if (gltfClone.animations.length > 0) {
      mixer = new THREE.AnimationMixer(gltfClone.scene);
      mixer.clipAction(gltfClone.animations[0]).play();
    }
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.3, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.65;
    hit.userData.citizenId = cit.id;
    gltfClone.scene.add(hit);
    lod.addLevel(gltfClone.scene, 0);
    return {
      lod,
      mixer,
      leftLegPivot: null,
      rightLegPivot: null,
      leftArmPivot: null,
      rightArmPivot: null,
      torsoGroup: null,
      placard: null,
      phase: (h % 628) / 100,
    };
  }

  // LOD 0: Articulated Humanoid Figure
  const detailed = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: cit.shirtColor, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.86 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.68 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairCol, roughness: 0.85 });

  const makeLeg = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.44, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.38, 0.095), pantsMat);
    leg.position.y = -0.19;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, 0.14), shoeMat);
    shoe.position.set(0, -0.41, 0.02);
    pivot.add(leg, shoe);
    return pivot;
  };
  const leftLegPivot = makeLeg(-0.065);
  const rightLegPivot = makeLeg(0.065);
  detailed.add(leftLegPivot, rightLegPivot);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.46, 0);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.14), shirtMat);
  torso.position.y = 0.18;
  torsoGroup.add(torso);

  // Head + Hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), skinMat);
  head.position.y = 0.46;
  torsoGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.102, 9, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hair.position.set(0, 0.47, -0.01);
  hair.rotation.x = -0.2;
  torsoGroup.add(hair);

  // Backpack or briefcase prop for commuters/workers
  if (h % 3 === 0) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.22, 0.08),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 })
    );
    pack.position.set(0, 0.2, -0.1);
    torsoGroup.add(pack);
  }

  const makeArm = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.34, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.2, 0.08), shirtMat);
    sleeve.position.y = -0.1;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 0.07), skinMat);
    hand.position.y = -0.25;
    pivot.add(sleeve, hand);
    return pivot;
  };
  const leftArmPivot = makeArm(-0.16);
  const rightArmPivot = makeArm(0.16);
  torsoGroup.add(leftArmPivot, rightArmPivot);

  // Protest sign (visible when routine === 'protesting')
  const placard = new THREE.Group();
  placard.position.set(0.18, 0.38, 0.12);
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.55, 5),
    new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 })
  );
  stick.position.y = 0.22;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.18, 0.02),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.7 })
  );
  board.position.y = 0.48;
  placard.add(stick, board);
  placard.visible = false;
  torsoGroup.add(placard);

  detailed.add(torsoGroup);

  detailed.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = castShadows;
      obj.receiveShadow = false;
    }
  });

  // Invisible raycast hit proxy
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 1.25, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = 0.62;
  hitProxy.userData.citizenId = cit.id;
  detailed.add(hitProxy);

  // LOD 1: Lightweight distant silhouette (>55m)
  const farGroup = new THREE.Group();
  const farBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.14), shirtMat);
  farBody.position.y = 0.34;
  const farHead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), skinMat);
  farHead.position.y = 0.74;
  farGroup.add(farBody, farHead);

  lod.addLevel(detailed, 0);
  lod.addLevel(farGroup, 54);

  return {
    lod,
    mixer: null,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    torsoGroup,
    placard,
    phase: (h % 628) / 100,
  };
}

export function updateCitizenRigAnimation(
  rig: CitizenRig,
  routine: CitizenRoutine,
  moving: boolean,
  isPaused: boolean,
  timeSec: number,
  dt: number
): void {
  if (rig.mixer) {
    if (!isPaused) rig.mixer.update(dt);
    return;
  }

  if (rig.placard) {
    rig.placard.visible = routine === 'protesting';
  }

  if (!rig.leftLegPivot || !rig.rightLegPivot || !rig.leftArmPivot || !rig.rightArmPivot || !rig.torsoGroup) {
    return;
  }

  if (isPaused) return;

  if (moving) {
    const stride = Math.sin(timeSec * 8.5 + rig.phase) * 0.62;
    rig.leftLegPivot.rotation.x = stride;
    rig.rightLegPivot.rotation.x = -stride;
    rig.leftArmPivot.rotation.x = -stride * 0.75;
    rig.rightArmPivot.rotation.x =
      routine === 'protesting' ? -2.35 + Math.sin(timeSec * 5 + rig.phase) * 0.25 : stride * 0.75;
    rig.torsoGroup.position.y = 0.46 + Math.abs(Math.sin(timeSec * 8.5 + rig.phase)) * 0.035;
  } else {
    rig.leftLegPivot.rotation.x = 0;
    rig.rightLegPivot.rotation.x = 0;
    const idleBreath = Math.sin(timeSec * 2.2 + rig.phase) * 0.04;
    rig.leftArmPivot.rotation.x = idleBreath;
    rig.rightArmPivot.rotation.x =
      routine === 'protesting' ? -2.25 + Math.sin(timeSec * 4.5 + rig.phase) * 0.28 : -idleBreath;
    rig.torsoGroup.position.y = 0.46;
  }
}
