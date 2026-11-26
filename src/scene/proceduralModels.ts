import * as THREE from 'three';

export {
  createRealisticBuildingGroup,
  disposeBuildingSignCache,
  type BuildingBuildOptions,
} from './buildingModels';
export {
  getPbrTextureLibrary,
  resetPbrTexturesCache,
  type PbrTextureLibrary,
} from './pbrTextures';
export {
  createRealisticCitizenRig,
  createRealisticVehicleRig,
  updateCitizenRigAnimation,
  type CitizenRig,
  type VehicleRig,
} from './vehiclesAndCitizens';

export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}
