import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { BUILDINGS, LEVEL_ORDER } from '../data/buildings';
import { GRID_SIZE, tileToWorld, worldToTile } from '../simulation/cityEngine';
import { useGameStore } from '../store/gameStore';
import { GraphicsQuality, GridTile, MapOverlayMode } from '../types/game';
import { gltfAssetPipeline } from './assetPipeline';
import { createRealisticBuildingGroup, disposeBuildingSignCache } from './buildingModels';
import { getPbrTextureLibrary, PbrTextureLibrary, resetPbrTexturesCache } from './pbrTextures';
import { disposeObjectTree } from './proceduralModels';
import {
  createAnimatedRiverAndLandscape,
  createConnectedRoadTileGroup,
  createContextualOverlayRig,
  createContinuousTerrain,
  getRoadNeighbors,
  PLAYABLE_HALF,
  riverCenterZ,
  terrainHeightAt,
} from './terrainAndRoads';
import {
  createRealisticCitizenRig,
  createRealisticVehicleRig,
  CitizenRig,
  updateCitizenRigAnimation,
  VehicleRig,
} from './vehiclesAndCitizens';
import { buildWildForestInstances, ForestTreeInstance } from './vegetation';

const _vec3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _color = new THREE.Color();

function getOverlayColor(tile: GridTile, mode: MapOverlayMode): string {
  const lerpHex = (t: number, low: string, mid: string, high: string) => {
    const c = new THREE.Color();
    const clamped = Math.max(0, Math.min(1, t));
    if (clamped < 0.5) {
      c.lerpColors(new THREE.Color(low), new THREE.Color(mid), clamped * 2);
    } else {
      c.lerpColors(new THREE.Color(mid), new THREE.Color(high), (clamped - 0.5) * 2);
    }
    return `#${c.getHexString()}`;
  };

  switch (mode) {
    case 'safety':
      return lerpHex(tile.safetyScore / 100, '#ef4444', '#f59e0b', '#10b981');
    case 'traffic':
      return lerpHex(tile.trafficScore / 100, '#10b981', '#f59e0b', '#ef4444');
    case 'pollution':
      return lerpHex(tile.pollutionScore / 60, '#10b981', '#f59e0b', '#7f1d1d');
    case 'land_value':
      return lerpHex((tile.landValue - 15000) / 140000, '#334155', '#3b82f6', '#fbbf24');
    case 'education':
      return lerpHex(tile.educationScore / 100, '#ef4444', '#eab308', '#06b6d4');
    case 'health':
      return lerpHex(tile.healthScore / 100, '#ef4444', '#f59e0b', '#22c55e');
    case 'employment':
      return tile.building && BUILDINGS[tile.building.type].jobs > 0
        ? '#3b82f6'
        : tile.roadAccess
        ? '#1e293b'
        : '#0f172a';
    case 'happiness':
      return lerpHex(tile.happinessScore / 100, '#ef4444', '#f59e0b', '#22c55e');
    case 'popularity':
      return lerpHex(tile.happinessScore / 100, '#dc2626', '#facc15', '#10b981');
    case 'services':
      return lerpHex(tile.serviceCoverage / 100, '#475569', '#0ea5e9', '#10b981');
    default:
      return '#4d7c3f';
  }
}

function buildOuterForestList(quality: GraphicsQuality): ForestTreeInstance[] {
  const count = quality === 'low' ? 75 : quality === 'medium' ? 140 : 210;
  const list: ForestTreeInstance[] = [];
  const speciesCycle: ForestTreeInstance['species'][] = [
    'broadleaf',
    'broadleaf',
    'ipe_yellow',
    'palm',
    'ipe_purple',
  ];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 7) * 0.08;
    const dist = PLAYABLE_HALF + 8 + ((i * 23) % 68);
    const wx = Math.cos(angle) * dist;
    const wz = Math.sin(angle) * dist;
    // Skip river channel water surface
    if (Math.abs(wz - riverCenterZ(wx)) < 19) continue;
    const wy = terrainHeightAt(wx, wz);
    list.push({
      wx,
      wz,
      wy,
      scale: 0.9 + ((i * 11) % 35) / 100,
      yaw: (i * 1.37) % (Math.PI * 2),
      species: speciesCycle[i % speciesCycle.length],
    });
  }
  return list;
}

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, factor);
}

export function CityViewport() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  const sceneRevision = useGameStore((s) => s.sceneRevision);
  const overlayRevision = useGameStore((s) => s.overlayRevision);
  const mapOverlay = useGameStore((s) => s.mapOverlay);
  const selectedTile = useGameStore((s) => s.selectedTile);
  const tool = useGameStore((s) => s.tool);
  const selectedBuildingType = useGameStore((s) => s.selectedBuildingType);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const movingFromTile = useGameStore((s) => s.movingFromTile);
  const cameraFocusTarget = useGameStore((s) => s.cameraFocusTarget);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const cameraMode = useGameStore((s) => s.cameraMode);

  const rebuildCityRef = useRef<() => void>(() => {});
  const rebuildOverlayRef = useRef<() => void>(() => {});
  const updateGhostRef = useRef<(tile: { x: number; z: number } | null) => void>(() => {});
  const applyQualityRef = useRef<(q: GraphicsQuality) => void>(() => {});
  const applyCameraModeRef = useRef<(mode: string) => void>(() => {});
  const focusTargetRef = useRef<{ x: number; z: number } | null>(null);
  const hoverTileRef = useRef<{ x: number; z: number } | null>(null);

  useEffect(() => {
    if (cameraFocusTarget) {
      focusTargetRef.current = { x: cameraFocusTarget.x, z: cameraFocusTarget.z };
    }
  }, [cameraFocusTarget]);

  useEffect(() => {
    rebuildCityRef.current();
  }, [sceneRevision]);

  useEffect(() => {
    rebuildOverlayRef.current();
  }, [mapOverlay, selectedTile, movingFromTile, tool, sceneRevision, overlayRevision]);

  useEffect(() => {
    updateGhostRef.current(hoverTileRef.current);
  }, [tool, selectedBuildingType, buildRotation, movingFromTile]);

  useEffect(() => {
    applyQualityRef.current(graphicsQuality);
  }, [graphicsQuality]);

  useEffect(() => {
    applyCameraModeRef.current(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const initialQuality = useGameStore.getState().graphicsQuality;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setSize(mount.clientWidth, Math.max(1, mount.clientHeight));
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    let isContextLost = false;
    let envRenderTarget: THREE.WebGLRenderTarget | null = null;
    let activeQuality: GraphicsQuality = initialQuality;

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#8ec5e8', 0.0034);
    scene.background = new THREE.Color('#8ec5e8');
    scene.fog = fog;

    const generateEnvMap = () => {
      if (envRenderTarget) {
        envRenderTarget.dispose();
        envRenderTarget = null;
      }
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRenderTarget.texture;
      scene.environmentIntensity = 0.72;
      roomEnv.dispose();
      pmremGenerator.dispose();
    };
    generateEnvMap();

    let pbr: PbrTextureLibrary = getPbrTextureLibrary(renderer, activeQuality);

    // Camera (Perspective cinematic urban overview)
    const camera = new THREE.PerspectiveCamera(
      38,
      mount.clientWidth / Math.max(1, mount.clientHeight),
      0.4,
      520
    );
    camera.position.set(46, 38, 46);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.075;
    controls.minPolarAngle = Math.PI / 11;
    controls.maxPolarAngle = Math.PI / 2.24;
    controls.minDistance = 14;
    controls.maxDistance = 124;
    controls.target.set(0, 0, 0);

    controls.addEventListener('start', () => {
      focusTargetRef.current = null;
      const st = useGameStore.getState();
      if (st.followCitizenId || st.followVehicleId || st.cameraMode === 'follow') {
        st.setFollowCitizen(null);
        st.setCameraMode('strategic');
      }
    });

    // 3-Point & 6-Phase Day/Night Lighting
    const hemiLight = new THREE.HemisphereLight('#bae6fd', '#4d5c38', 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff5e6', 2.05);
    sunLight.position.set(48, 66, 30);
    const d = 58;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 6;
    sunLight.shadow.camera.far = 195;
    sunLight.shadow.bias = -0.00045;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#93c5fd', 0.42);
    rimLight.position.set(-44, 24, -48);
    scene.add(rimLight);

    const windUniform = { value: 0 };
    const waterUniform = { value: 0 };

    const terrainContainer = new THREE.Group();
    const buildingsContainer = new THREE.Group();
    const markersContainer = new THREE.Group();
    const citizensContainer = new THREE.Group();
    const vehiclesContainer = new THREE.Group();
    const ghostGroup = new THREE.Group();
    ghostGroup.visible = false;

    const overlayRig = createContextualOverlayRig();
    scene.add(
      terrainContainer,
      overlayRig.group,
      buildingsContainer,
      markersContainer,
      citizensContainer,
      vehiclesContainer,
      ghostGroup
    );

    const citizenRigs = new Map<string, CitizenRig>();
    const vehicleRigs = new Map<string, VehicleRig>();
    const vehicleYawMap = new Map<string, number>();
    let lastNightState = -1;

    // Post-processing state (hardware GPU + High/Ultra only)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let fxaaPass: ShaderPass | null = null;

    const disposeComposer = () => {
      if (composer) {
        composer.passes.forEach((p) => {
          if ('dispose' in p && typeof (p as { dispose?: () => void }).dispose === 'function') {
            (p as { dispose: () => void }).dispose();
          }
        });
        composer.dispose();
        composer = null;
        bloomPass = null;
        fxaaPass = null;
      }
    };

    const configureRendererAndPost = (q: GraphicsQuality) => {
      const w = mount.clientWidth;
      const h = Math.max(1, mount.clientHeight);
      const maxDpr = q === 'low' ? 1 : q === 'medium' ? 1.5 : 2;
      const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h);

      const shadowsEnabled = !isSoftwareGl && q !== 'low';
      renderer.shadowMap.enabled = shadowsEnabled;
      sunLight.castShadow = shadowsEnabled;

      const shadowRes = q === 'ultra' ? 2048 : q === 'high' ? 2048 : 1024;
      if (sunLight.shadow.mapSize.width !== shadowRes) {
        sunLight.shadow.mapSize.width = shadowRes;
        sunLight.shadow.mapSize.height = shadowRes;
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }

      disposeComposer();
      if (!isSoftwareGl && (q === 'high' || q === 'ultra')) {
        composer = new EffectComposer(renderer);
        composer.setPixelRatio(dpr);
        composer.setSize(w, h);
        composer.addPass(new RenderPass(scene, camera));

        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(w, h),
          q === 'ultra' ? 0.22 : 0.16,
          0.35,
          0.88
        );
        composer.addPass(bloomPass);

        fxaaPass = new ShaderPass(FXAAShader);
        fxaaPass.material.uniforms['resolution'].value.set(1 / (w * dpr), 1 / (h * dpr));
        composer.addPass(fxaaPass);

        composer.addPass(new OutputPass());
      }
    };

    const rebuildEnvironmentTerrain = () => {
      while (terrainContainer.children.length > 0) {
        const c = terrainContainer.children[0];
        terrainContainer.remove(c);
        disposeObjectTree(c);
      }
      const castShadows = !isSoftwareGl && activeQuality !== 'low';
      const terrain = createContinuousTerrain(pbr, activeQuality);
      const riverAndRocks = createAnimatedRiverAndLandscape(
        pbr,
        activeQuality,
        waterUniform,
        castShadows
      );
      const outerForest = buildWildForestInstances(
        buildOuterForestList(activeQuality),
        activeQuality,
        windUniform,
        castShadows
      );
      terrainContainer.add(terrain, riverAndRocks, outerForest);
    };

    const rebuildCity = () => {
      const state = useGameStore.getState().game;
      const tod = state.timeOfDay;
      const nightIntensity = tod >= 18.5 || tod <= 5.8 ? 1.0 : 0.0;
      lastNightState = nightIntensity;
      const castShadows = !isSoftwareGl && activeQuality !== 'low';

      while (buildingsContainer.children.length > 0) {
        const c = buildingsContainer.children[0];
        buildingsContainer.remove(c);
        disposeObjectTree(c);
      }
      while (markersContainer.children.length > 0) {
        const m = markersContainer.children[0];
        markersContainer.remove(m);
        disposeObjectTree(m);
      }

      const cityTrees: ForestTreeInstance[] = [];
      const speciesOrder: ForestTreeInstance['species'][] = [
        'broadleaf',
        'ipe_yellow',
        'palm',
        'ipe_purple',
      ];

      for (let x = 0; x < GRID_SIZE; x++) {
        for (let z = 0; z < GRID_SIZE; z++) {
          const tile = state.tiles[x][z];
          const w = tileToWorld(x, z);

          if (tile.building) {
            const b = tile.building;
            if (b.type === 'road' || b.type === 'avenue') {
              const neighbors = getRoadNeighbors(state.tiles, x, z);
              const roadGrp = createConnectedRoadTileGroup(
                b.type,
                x,
                z,
                neighbors,
                nightIntensity,
                state.budgets.infrastructure,
                pbr,
                castShadows
              );
              roadGrp.position.set(w.wx, 0, w.wz);
              buildingsContainer.add(roadGrp);
            } else {
              const bGroup = createRealisticBuildingGroup(
                {
                  type: b.type,
                  level: b.level,
                  nightIntensity,
                  tileX: x,
                  tileZ: z,
                  condition: b.condition,
                  pollutionScore: tile.pollutionScore,
                  castShadows,
                },
                pbr
              );
              bGroup.position.set(w.wx, 0, w.wz);
              bGroup.rotation.y = (b.rotation * Math.PI) / 2;
              buildingsContainer.add(bGroup);
            }
          } else if (tile.hasTrees) {
            const count = activeQuality === 'low' ? 1 : 2;
            for (let k = 0; k < count; k++) {
              const seed = x * 31 + z * 19 + k * 7;
              const jx = k === 0 ? ((seed % 9) - 4) * 0.22 : (((seed * 3) % 9) - 4) * 0.24;
              const jz = k === 0 ? (((seed * 5) % 9) - 4) * 0.22 : (((seed * 7) % 9) - 4) * 0.24;
              cityTrees.push({
                wx: w.wx + jx,
                wz: w.wz + jz,
                wy: 0,
                scale: 0.78 + (seed % 5) * 0.08,
                yaw: (seed * 1.1) % (Math.PI * 2),
                species: speciesOrder[seed % speciesOrder.length],
              });
            }
          }

          if (tile.ownership === 'occupied_conflict') {
            const marker = new THREE.Group();
            marker.position.set(w.wx, 0, w.wz);
            const post = new THREE.Mesh(
              new THREE.CylinderGeometry(0.06, 0.08, 1.15, 6),
              new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.5 })
            );
            post.position.y = 0.58;
            const beacon = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.26, 0),
              new THREE.MeshStandardMaterial({
                color: '#f59e0b',
                emissive: '#ea580c',
                emissiveIntensity: 0.75,
              })
            );
            beacon.position.y = 1.32;
            marker.add(post, beacon);
            markersContainer.add(marker);
          }
        }
      }

      if (cityTrees.length > 0) {
        const forestMesh = buildWildForestInstances(
          cityTrees,
          activeQuality,
          windUniform,
          castShadows
        );
        buildingsContainer.add(forestMesh);
      }
    };

    const rebuildOverlay = () => {
      const s = useGameStore.getState();
      const showGrid =
        s.tool !== 'select' ||
        s.mapOverlay !== 'normal' ||
        s.selectedTile !== null ||
        s.movingFromTile !== null;
      overlayRig.update(
        s.game.tiles,
        s.mapOverlay,
        showGrid,
        s.selectedTile,
        s.movingFromTile,
        (t) => getOverlayColor(t, s.mapOverlay)
      );
    };

    const updateGhost = (hover: { x: number; z: number } | null) => {
      while (ghostGroup.children.length > 0) {
        const c = ghostGroup.children[0];
        ghostGroup.remove(c);
        disposeObjectTree(c);
      }
      const s = useGameStore.getState();
      if (!hover || (s.tool !== 'build' && !(s.tool === 'move' && s.movingFromTile))) {
        ghostGroup.visible = false;
        return;
      }

      const tile = s.game.tiles[hover.x]?.[hover.z];
      if (!tile) {
        ghostGroup.visible = false;
        return;
      }

      let previewType = s.selectedBuildingType;
      let previewRot = s.buildRotation;
      let valid = !tile.building && tile.ownership !== 'occupied_conflict';

      if (s.tool === 'move' && s.movingFromTile) {
        const src = s.game.tiles[s.movingFromTile.x]?.[s.movingFromTile.z]?.building;
        if (!src) {
          ghostGroup.visible = false;
          return;
        }
        previewType = src.type;
        previewRot = src.rotation;
        valid = valid && s.game.treasury >= 8000;
      } else {
        const def = BUILDINGS[previewType];
        const landFee = tile.ownership === 'municipal' ? 0 : Math.round(tile.landValue * 0.35);
        const unlocked = LEVEL_ORDER[s.game.cityLevel] >= LEVEL_ORDER[def.unlockLevel];
        valid = valid && unlocked && s.game.treasury >= def.cost + landFee;
      }

      const preview = createRealisticBuildingGroup(
        {
          type: previewType,
          level: 1,
          nightIntensity: 0,
          tileX: hover.x,
          tileZ: hover.z,
          castShadows: false,
        },
        pbr
      );
      const tint = valid ? '#10b981' : '#ef4444';
      const ghostMat = new THREE.MeshStandardMaterial({
        color: tint,
        transparent: true,
        opacity: 0.56,
        roughness: 0.45,
      });
      preview.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).material = ghostMat;
          obj.castShadow = false;
        }
      });

      const w = tileToWorld(hover.x, hover.z);
      ghostGroup.add(preview);
      ghostGroup.position.set(w.wx, 0.04, w.wz);
      ghostGroup.rotation.y = (previewRot * Math.PI) / 2;
      ghostGroup.visible = true;
    };

    const applyQuality = (q: GraphicsQuality) => {
      activeQuality = q;
      pbr = getPbrTextureLibrary(renderer, q);
      configureRendererAndPost(q);
      rebuildEnvironmentTerrain();
      rebuildCity();
      rebuildOverlay();
      if (!isSoftwareGl) renderer.compile(scene, camera);
    };

    const applyCameraMode = (mode: string) => {
      if (mode === 'drone') {
        camera.fov = 48;
        camera.updateProjectionMatrix();
        controls.minPolarAngle = Math.PI / 8;
        controls.maxPolarAngle = Math.PI / 2.06;
        controls.minDistance = 5.5;
        controls.maxDistance = 62;
        const offset = camera.position.clone().sub(controls.target);
        if (offset.length() > 26) {
          offset.setLength(22);
          offset.y = Math.max(7.5, offset.y * 0.6);
          camera.position.copy(controls.target).add(offset);
        }
      } else if (mode === 'follow') {
        camera.fov = 44;
        camera.updateProjectionMatrix();
        controls.minPolarAngle = Math.PI / 8;
        controls.maxPolarAngle = Math.PI / 2.08;
        controls.minDistance = 4.5;
        controls.maxDistance = 28;
      } else {
        camera.fov = 38;
        camera.updateProjectionMatrix();
        controls.minPolarAngle = Math.PI / 11;
        controls.maxPolarAngle = Math.PI / 2.24;
        controls.minDistance = 14;
        controls.maxDistance = 124;
      }
    };

    rebuildCityRef.current = rebuildCity;
    rebuildOverlayRef.current = rebuildOverlay;
    updateGhostRef.current = updateGhost;
    applyQualityRef.current = applyQuality;
    applyCameraModeRef.current = applyCameraMode;

    configureRendererAndPost(activeQuality);
    rebuildEnvironmentTerrain();
    rebuildCity();
    rebuildOverlay();
    applyCameraMode(useGameStore.getState().cameraMode);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Async preload of any registered GLTFs (zero 404s unless registered)
    let disposed = false;
    void gltfAssetPipeline.preloadRegisteredAssets().then(() => {
      if (!disposed && !isContextLost) rebuildCity();
    });

    // Raycaster & Input Handlers
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let pointerDownPos = { x: 0, y: 0 };
    let pointerDownButton = -1;
    let lastMoveRaycast = 0;

    const getPointerNDC = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isContextLost) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      pointerDownButton = e.button;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isContextLost) return;
      const now = performance.now();
      if (now - lastMoveRaycast < 42) return;
      lastMoveRaycast = now;
      getPointerNDC(e);
      raycaster.setFromCamera(pointer, camera);
      const hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, hit)) {
        const t = worldToTile(hit.x, hit.z);
        if (t?.x !== hoverTileRef.current?.x || t?.z !== hoverTileRef.current?.z) {
          hoverTileRef.current = t;
          updateGhost(t);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isContextLost) {
        pointerDownButton = -1;
        return;
      }
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6 || e.button !== 0 || pointerDownButton !== 0 || (e.buttons & 2) !== 0) {
        pointerDownButton = -1;
        return;
      }
      pointerDownButton = -1;

      getPointerNDC(e);
      raycaster.setFromCamera(pointer, camera);

      const currentTool = useGameStore.getState().tool;
      if (currentTool === 'select') {
        const citHits = raycaster.intersectObjects(citizensContainer.children, true);
        if (citHits.length > 0) {
          let obj: THREE.Object3D | null = citHits[0].object;
          while (obj && !obj.userData.citizenId) {
            obj = obj.parent;
          }
          if (obj?.userData.citizenId) {
            useGameStore.getState().selectCitizen(obj.userData.citizenId);
            return;
          }
        }

        const vehHits = raycaster.intersectObjects(vehiclesContainer.children, true);
        if (vehHits.length > 0) {
          let obj: THREE.Object3D | null = vehHits[0].object;
          while (obj && !obj.userData.vehicleId) {
            obj = obj.parent;
          }
          if (obj?.userData.vehicleId) {
            useGameStore.getState().setFollowVehicle(obj.userData.vehicleId);
            useGameStore.getState().showToast('Modo Acompanhamento: seguindo veículo na via.', 'info');
            return;
          }
        }
      }

      const hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, hit)) {
        const t = worldToTile(hit.x, hit.z);
        if (t) {
          useGameStore.getState().handleTileClick(t.x, t.z);
        }
      }
    };

    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keys[e.code] = true;
      if (e.code === 'KeyR') {
        useGameStore.getState().rotateBuild();
      } else if (e.code === 'Escape') {
        useGameStore.getState().setTool('select');
        useGameStore.getState().clearSelection();
      } else if (e.code === 'KeyH') {
        useGameStore.getState().toggleHudCollapsed();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const canvas = renderer.domElement;
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        const dpr = renderer.getPixelRatio();
        composer.setSize(w, h);
        if (bloomPass) bloomPass.resolution.set(w, h);
        if (fxaaPass) fxaaPass.material.uniforms['resolution'].value.set(1 / (w * dpr), 1 / (h * dpr));
      }
    };
    window.addEventListener('resize', onResize);

    // Main Render & Simulation Loop
    let frameId = 0;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || isContextLost) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const syncDynamicActors = (dt: number, timeSec: number) => {
      const store = useGameStore.getState();
      const state = store.game;
      const selCit = store.selectedCitizenId;
      const isPaused =
        state.simSpeed === 0 ||
        state.gameEndReason !== null ||
        state.activeEvent !== null ||
        state.electionPending ||
        state.activeAuction !== null;
      const castShadows = !isSoftwareGl && activeQuality !== 'low';
      const isNight = state.timeOfDay >= 18.5 || state.timeOfDay <= 5.8;

      // Citizens
      const activeCitIds = new Set<string>();
      for (const cit of state.citizens) {
        activeCitIds.add(cit.id);
        let rig = citizenRigs.get(cit.id);
        if (!rig) {
          rig = createRealisticCitizenRig(cit, castShadows);
          citizenRigs.set(cit.id, rig);
          citizensContainer.add(rig.lod);
        }
        rig.lod.position.set(cit.posX, 0.08, cit.posZ);
        const dx = cit.targetX - cit.posX;
        const dz = cit.targetZ - cit.posZ;
        const moving = !isPaused && Math.hypot(dx, dz) > 0.28;
        if (moving) {
          const targetYaw = Math.atan2(dx, dz);
          rig.lod.rotation.y = lerpAngle(rig.lod.rotation.y, targetYaw, dt * 10);
        }
        rig.lod.scale.setScalar(selCit === cit.id ? 1.32 : 1.0);
        updateCitizenRigAnimation(rig, cit.routine, moving, isPaused, timeSec, dt);
      }
      for (const [id, rig] of citizenRigs.entries()) {
        if (!activeCitIds.has(id)) {
          citizensContainer.remove(rig.lod);
          disposeObjectTree(rig.lod);
          citizenRigs.delete(id);
        }
      }

      // Vehicles
      const activeVehIds = new Set<string>();
      for (const veh of state.vehicles) {
        activeVehIds.add(veh.id);
        let rig = vehicleRigs.get(veh.id);
        if (!rig) {
          rig = createRealisticVehicleRig(veh, castShadows);
          vehicleRigs.set(veh.id, rig);
          vehicleYawMap.set(veh.id, Math.atan2(-veh.dirZ, veh.dirX));
          vehiclesContainer.add(rig.group);
        }
        rig.group.position.set(veh.posX, 0.085, veh.posZ);
        const targetYaw = Math.atan2(-veh.dirZ, veh.dirX);
        const curYaw = vehicleYawMap.get(veh.id) ?? targetYaw;
        const nextYaw = lerpAngle(curYaw, targetYaw, dt * 12);
        vehicleYawMap.set(veh.id, nextYaw);
        rig.group.rotation.y = nextYaw;

        const turning = Math.abs(targetYaw - curYaw) > 0.12;
        const hlIntensity = isNight ? 1.75 : 0.22;
        const tlIntensity = isPaused || turning ? 1.65 : isNight ? 0.8 : 0.18;
        for (const hl of rig.headlights) hl.emissiveIntensity = hlIntensity;
        for (const tl of rig.taillights) tl.emissiveIntensity = tlIntensity;
        for (let ei = 0; ei < rig.emergencyLights.length; ei++) {
          const blink = Math.sin(timeSec * 10 + ei * Math.PI) > 0 ? 1.8 : 0.25;
          rig.emergencyLights[ei].emissiveIntensity = isPaused ? 0.45 : blink;
        }
        if (!isPaused) {
          const wheelSpin = veh.speed * dt * 2.2;
          for (const w of rig.wheels) w.rotation.z -= wheelSpin;
        }
      }
      for (const [id, rig] of vehicleRigs.entries()) {
        if (!activeVehIds.has(id)) {
          vehiclesContainer.remove(rig.group);
          disposeObjectTree(rig.group);
          vehicleRigs.delete(id);
          vehicleYawMap.delete(id);
        }
      }
    };

    const skyDawn = new THREE.Color('#e09e7d');
    const skyMorning = new THREE.Color('#8ac4e6');
    const skyNoon = new THREE.Color('#77b6e3');
    const skySunset = new THREE.Color('#d97753');
    const skyDusk = new THREE.Color('#1f2f52');
    const skyNight = new THREE.Color('#0f1a33');

    const updateDayNightLighting = () => {
      const tod = useGameStore.getState().game.timeOfDay; // 0..24
      const sunAngle = ((tod - 6) / 24) * Math.PI * 2;
      const sunY = Math.sin(sunAngle);
      const sunX = Math.cos(sunAngle);

      sunLight.position.set(sunX * 68, Math.max(10, sunY * 76), 28);

      const isNightState = tod >= 18.5 || tod <= 5.8 ? 1 : 0;
      if (isNightState !== lastNightState && lastNightState !== -1) {
        rebuildCity();
      }

      if (tod >= 5.5 && tod < 7.5) {
        const t = (tod - 5.5) / 2.0;
        _color.lerpColors(skyDawn, skyMorning, t);
        sunLight.color.set('#fdba74').lerp(new THREE.Color('#fff5e6'), t);
        sunLight.intensity = 0.85 + t * 1.1;
        hemiLight.intensity = 0.46 + t * 0.28;
        fog.density = 0.0042 - t * 0.0008;
      } else if (tod >= 7.5 && tod < 11.5) {
        const t = (tod - 7.5) / 4.0;
        _color.lerpColors(skyMorning, skyNoon, t);
        sunLight.color.set('#fff7ed');
        sunLight.intensity = 1.95 + t * 0.2;
        hemiLight.intensity = 0.76;
        fog.density = 0.0032;
      } else if (tod >= 11.5 && tod < 15.8) {
        _color.copy(skyNoon);
        sunLight.color.set('#fffbeb');
        sunLight.intensity = 2.15;
        hemiLight.intensity = 0.8;
        fog.density = 0.003;
      } else if (tod >= 15.8 && tod < 18.5) {
        const t = (tod - 15.8) / 2.7;
        _color.lerpColors(skyNoon, skySunset, t);
        sunLight.color.set('#fff5e6').lerp(new THREE.Color('#fb923c'), t);
        sunLight.intensity = 2.1 - t * 1.05;
        hemiLight.intensity = 0.76 - t * 0.24;
        fog.density = 0.0032 + t * 0.0011;
      } else if (tod >= 18.5 && tod < 20.2) {
        const t = (tod - 18.5) / 1.7;
        _color.lerpColors(skyDusk, skyNight, t);
        sunLight.color.set('#93c5fd');
        sunLight.intensity = 0.82 - t * 0.22;
        hemiLight.intensity = 0.48 - t * 0.05;
        fog.density = 0.0041;
      } else {
        _color.copy(skyNight);
        sunLight.color.set('#8eb8f0');
        sunLight.intensity = 0.6;
        hemiLight.intensity = 0.44;
        fog.density = 0.0039;
      }

      (scene.background as THREE.Color).copy(_color);
      fog.color.copy(_color);
    };

    const tick = () => {
      if (disposed || isContextLost) return;
      const now = performance.now();
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      const timeSec = now * 0.001;
      lastTime = now;

      const store = useGameStore.getState();
      store.advanceFrame(dt);

      const isPaused =
        store.game.simSpeed === 0 ||
        store.game.gameEndReason !== null ||
        store.game.activeEvent !== null ||
        store.game.electionPending ||
        store.game.activeAuction !== null;

      if (!isPaused) {
        windUniform.value += dt;
        waterUniform.value += dt;
      }

      const panSpeed = (store.cameraMode === 'drone' ? 24 : 34) * dt;
      let moveFwd = 0;
      let moveRight = 0;
      if (keys['KeyW'] || keys['ArrowUp']) moveFwd += 1;
      if (keys['KeyS'] || keys['ArrowDown']) moveFwd -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) moveRight += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) moveRight -= 1;

      if (moveFwd !== 0 || moveRight !== 0) {
        focusTargetRef.current = null;
        if (store.followCitizenId || store.followVehicleId) {
          store.setFollowCitizen(null);
          store.setCameraMode('strategic');
        }
        camera.getWorldDirection(_forward);
        _forward.y = 0;
        _forward.normalize();
        _right.crossVectors(_forward, camera.up).normalize();
        _vec3
          .set(0, 0, 0)
          .addScaledVector(_forward, moveFwd * panSpeed)
          .addScaledVector(_right, moveRight * panSpeed);
        camera.position.add(_vec3);
        controls.target.add(_vec3);
      }

      if (store.followCitizenId) {
        const cit = store.game.citizens.find((c) => c.id === store.followCitizenId);
        if (cit) {
          controls.target.x = THREE.MathUtils.damp(controls.target.x, cit.posX, 5.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, cit.posZ, 5.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, 0.85, 5.5, dt);
        }
      } else if (store.followVehicleId) {
        const veh = store.game.vehicles.find((v) => v.id === store.followVehicleId);
        if (veh) {
          controls.target.x = THREE.MathUtils.damp(controls.target.x, veh.posX, 6.0, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, veh.posZ, 6.0, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, 0.55, 6.0, dt);
        }
      } else if (focusTargetRef.current) {
        const w = tileToWorld(focusTargetRef.current.x, focusTargetRef.current.z);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, w.wx, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, w.wz, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, 0, 6, dt);
        if (Math.hypot(controls.target.x - w.wx, controls.target.z - w.wz) < 0.25) {
          focusTargetRef.current = null;
        }
      } else {
        controls.target.y = THREE.MathUtils.damp(controls.target.y, 0, 5, dt);
      }

      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -56, 56);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -56, 56);

      controls.update();

      // Prevent camera from ever clipping below ground or water level
      const minClearanceY = Math.max(0, terrainHeightAt(camera.position.x, camera.position.z)) + 1.5;
      if (camera.position.y < minClearanceY) {
        camera.position.y = minClearanceY;
      }

      syncDynamicActors(dt, timeSec);
      updateDayNightLighting();

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      setContextLost(true);
    };

    const onContextRestored = () => {
      if (disposed) return;
      isContextLost = false;
      setContextLost(false);
      resetPbrTexturesCache();
      disposeBuildingSignCache();
      pbr = getPbrTextureLibrary(renderer, activeQuality);
      generateEnvMap();
      configureRendererAndPost(activeQuality);
      rebuildEnvironmentTerrain();
      rebuildCity();
      rebuildOverlay();
      if (!isSoftwareGl) renderer.compile(scene, camera);
      lastTime = performance.now();
      tick();
    };

    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      disposeComposer();
      if (envRenderTarget) {
        envRenderTarget.dispose();
        envRenderTarget = null;
      }
      overlayRig.dispose();
      disposeObjectTree(scene);
      resetPbrTexturesCache();
      disposeBuildingSignCache();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      <div ref={containerRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 text-slate-100 z-50">
          <div className="max-w-md text-center p-6 border border-white/10 rounded-xl bg-slate-900">
            <h2 className="font-display text-xl font-semibold mb-2">
              Contexto gráfico WebGL restaurando
            </h2>
            <p className="text-sm text-slate-300">
              Aguarde um instante enquanto o motor tridimensional da cidade é reinicializado.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
