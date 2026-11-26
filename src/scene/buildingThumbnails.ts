import * as THREE from 'three';
import { BUILDING_LIST } from '../data/buildings';
import { BuildingTypeId } from '../types/game';
import { createRealisticBuildingGroup } from './buildingModels';
import { createPbrTextureLibrary, PbrTextureLibrary } from './pbrTextures';
import { disposeObjectTree } from './proceduralModels';

const thumbnailCache = new Map<BuildingTypeId, string>();
let batchGenerated = false;

export function generateAllBuildingThumbnails(): void {
  if (batchGenerated || typeof document === 'undefined') return;
  batchGenerated = true;

  let renderer: THREE.WebGLRenderer | null = null;
  let pbr: PbrTextureLibrary | null = null;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(128, 128);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#bae6fd', '#475569', 1.15);
    const sun = new THREE.DirectionalLight('#fff7ed', 2.2);
    sun.position.set(5, 8, 6);
    const fill = new THREE.DirectionalLight('#93c5fd', 0.65);
    fill.position.set(-5, 4, -4);
    scene.add(hemi, sun, fill);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    pbr = createPbrTextureLibrary(1, 'low');

    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();

    for (const def of BUILDING_LIST) {
      const grp = createRealisticBuildingGroup(
        {
          type: def.id,
          level: 1,
          nightIntensity: 0.15,
          tileX: 3,
          tileZ: 5,
          castShadows: false,
        },
        pbr
      );
      scene.add(grp);

      box.setFromObject(grp);
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z, 2.2);
      const dist = maxDim * 1.95;
      camera.position.set(center.x + dist * 0.68, center.y + dist * 0.56, center.z + dist * 0.72);
      camera.lookAt(center.x, center.y * 0.85, center.z);

      renderer.render(scene, camera);
      thumbnailCache.set(def.id, renderer.domElement.toDataURL('image/png'));

      scene.remove(grp);
      disposeObjectTree(grp);
    }
  } catch {
    // Graceful fallback if offscreen WebGL is unavailable
  } finally {
    if (pbr) {
      pbr.dispose();
    }
    if (renderer) {
      renderer.dispose();
    }
  }
}

export function getBuildingThumbnail(type: BuildingTypeId): string | null {
  if (!batchGenerated) {
    generateAllBuildingThumbnails();
  }
  return thumbnailCache.get(type) ?? null;
}
