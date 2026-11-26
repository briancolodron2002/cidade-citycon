import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

export type AssetCategory =
  | 'buildings'
  | 'vehicles'
  | 'characters'
  | 'vegetation'
  | 'urban'
  | 'textures'
  | 'environment';

export interface RegisteredGltfAsset {
  key: string;
  category: AssetCategory;
  /** Local relative URL under public/assets/... */
  url: string;
  targetFootprint?: number;
  targetHeight?: number;
  license: string;
  author: string;
}

/**
 * Local GLTF/GLB Asset Manifest.
 * Only assets physically placed in `public/assets/...` and registered here are fetched
 * to prevent 404 network errors. Registered keys override the procedural PBR builders
 * automatically upon asynchronous preload.
 */
export const REGISTERED_GLTF_ASSETS: Record<string, RegisteredGltfAsset> = {};

class GltfAssetPipeline {
  private loader: GLTFLoader | null = null;
  private cache = new Map<string, GLTF>();
  private pending = new Map<string, Promise<GLTF | null>>();

  private getLoader(): GLTFLoader {
    if (!this.loader) {
      this.loader = new GLTFLoader();
      const draco = new DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
      this.loader.setDRACOLoader(draco);
    }
    return this.loader;
  }

  hasAsset(key: string): boolean {
    return key in REGISTERED_GLTF_ASSETS;
  }

  getCachedClone(key: string): { scene: THREE.Group; animations: THREE.AnimationClip[] } | null {
    const gltf = this.cache.get(key);
    if (!gltf) return null;
    const cloned = gltf.scene.clone(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return { scene: cloned, animations: gltf.animations };
  }

  async preloadAsset(key: string): Promise<GLTF | null> {
    const entry = REGISTERED_GLTF_ASSETS[key];
    if (!entry) return null;
    if (this.cache.has(key)) return this.cache.get(key)!;
    if (this.pending.has(key)) return this.pending.get(key)!;

    const task = new Promise<GLTF | null>((resolve) => {
      this.getLoader().load(
        entry.url,
        (gltf) => {
          const root = gltf.scene;
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          if (entry.targetFootprint && Math.max(size.x, size.z) > 0.001) {
            const scale = entry.targetFootprint / Math.max(size.x, size.z);
            root.scale.multiplyScalar(scale);
          } else if (entry.targetHeight && size.y > 0.001) {
            const scale = entry.targetHeight / size.y;
            root.scale.multiplyScalar(scale);
          }

          // Re-ground at bottom-center pivot (0, 0, 0)
          const groundedBox = new THREE.Box3().setFromObject(root);
          groundedBox.getCenter(center);
          root.position.x -= center.x;
          root.position.z -= center.z;
          root.position.y -= groundedBox.min.y;

          this.cache.set(key, gltf);
          this.pending.delete(key);
          resolve(gltf);
        },
        undefined,
        () => {
          this.pending.delete(key);
          resolve(null);
        }
      );
    });

    this.pending.set(key, task);
    return task;
  }

  async preloadRegisteredAssets(): Promise<void> {
    const keys = Object.keys(REGISTERED_GLTF_ASSETS);
    if (keys.length === 0) return;
    await Promise.all(keys.map((k) => this.preloadAsset(k)));
  }

  dispose(): void {
    this.cache.forEach((gltf) => {
      gltf.scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    });
    this.cache.clear();
    this.pending.clear();
  }
}

export const gltfAssetPipeline = new GltfAssetPipeline();
