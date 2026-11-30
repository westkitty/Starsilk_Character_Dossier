import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { RingSegmentState, SimulationState } from '../simulation/types';
import { GRID_HEIGHT, GRID_WIDTH, type PlanetGrid } from '../simulation/planetGrid';

export type SceneCameraPreset =
  | 'inventory-orbit'
  | 'ascent-trajectory'
  | 'lesson4-equatorial'
  | 'lesson4-seam-focus'
  | 'lesson5-closeup'
  | 'lesson6-forensic'
  | 'conclusion-surface-sky';

interface PlanetRingSceneProps {
  simState: SimulationState;
  planetGrid: PlanetGrid;
  preset: SceneCameraPreset;
  chapterProgress?: number; // 0..1 within current chapter (used for Lesson 3 continuous camera rise)
  selectedSectorIndex?: number | null; // 0..35 segment or 0..5 regional sector highlight
  selectedRegionIndex?: number | null; // 0..5 planetary region focus
  lightAzimuthDeg?: number; // External solar illumination angle (no internal ring glow!)
  sectionCutAngleDeg?: number; // Lesson 5 movable cross-section plane angle
  onSelectSector?: (segmentIndex: number) => void;
  onSelectRegion?: (regionIndex: number) => void;
  onInspectPacket?: (packetId: string, batchId: string) => void;
  reducedMotion?: boolean;
  labelOverlay?: string;
}

const PLANET_RADIUS = 1.65;
const RING_INNER = 2.65;
const RING_OUTER = 3.22;

function createToonGradientTexture(): THREE.DataTexture {
  const bands = new Uint8Array([
    68, 68, 68, 255,
    126, 126, 126, 255,
    196, 196, 196, 255,
    248, 248, 248, 255,
  ]);
  const tex = new THREE.DataTexture(bands, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function paintPlanetTextureCanvas(
  canvas: HTMLCanvasElement,
  grid: PlanetGrid,
  selectedRegionIndex: number | null | undefined,
  isCanonical: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const cellW = w / GRID_WIDTH;
  const cellH = h / GRID_HEIGHT;

  for (let row = 0; row < GRID_HEIGHT; row++) {
    const isPolar = Math.abs((row + 0.5) / GRID_HEIGHT - 0.5) > 0.41;
    for (let col = 0; col < GRID_WIDTH; col++) {
      const idx = row * GRID_WIDTH + col;
      const elev = grid.elevation[idx];
      const dep = grid.harvestedFraction[idx];
      const reg = grid.regionIndex[idx];
      const inSelectedRegion =
        selectedRegionIndex !== null && selectedRegionIndex !== undefined && reg === selectedRegionIndex;

      // 1958–1961 muted cel gouache palette (desaturated olive, teal-slate, parchment ochre)
      let r = 98;
      let g = 114;
      let b = 88;
      if (isPolar) {
        r = 205;
        g = 197;
        b = 178;
      } else if (elev <= 0) {
        // Oceanic shelf
        r = isCanonical ? 54 : 62;
        g = isCanonical ? 84 : 80;
        b = isCanonical ? 88 : 82;
      } else if (elev < 0.28) {
        // Coastal loam & canopy basins
        r = isCanonical ? 64 : 74;
        g = isCanonical ? 90 : 88;
        b = isCanonical ? 62 : 66;
      } else if (elev < 0.55) {
        // Temperate steppe / plains
        r = isCanonical ? 96 : 104;
        g = isCanonical ? 112 : 108;
        b = isCanonical ? 78 : 80;
      } else {
        // Highland rock / strata
        r = 122;
        g = 111;
        b = 93;
      }

      // As material pools are harvested, surface scours into exposed pale mineral/chalk-ochre dust
      if (dep > 0.01) {
        const scar = Math.min(1, dep * 1.15);
        r = Math.round(r * (1 - scar) + 168 * scar);
        g = Math.round(g * (1 - scar) + 146 * scar);
        b = Math.round(b * (1 - scar) + 118 * scar);
      }

      if (inSelectedRegion) {
        r = Math.min(255, r + 24);
        g = Math.min(255, g + 18);
      }

      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(Math.floor(col * cellW), Math.floor(row * cellH), Math.ceil(cellW), Math.ceil(cellH));
    }
  }

  // Hand-drawn cel cartography latitude/longitude chalk lines & region boundaries
  ctx.strokeStyle = 'rgba(30, 25, 20, 0.24)';
  ctx.lineWidth = 1;
  for (let s = 0; s < 6; s++) {
    const x = (s / 6) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
}

function buildSegmentArcGeometry(
  seg: RingSegmentState,
  index: number,
  totalSegments: number
): THREE.BufferGeometry | null {
  const cov = Math.min(1, seg.shapedMaterial / Math.max(0.01, seg.targetMaterial));
  if (cov < 0.03) return null;

  const arcSpan = (Math.PI * 2) / totalSegments;
  // Irregular outer/inner radius variations (Blood Ring is NOT a machine-perfect smooth torus!)
  const a0 = index * arcSpan + (seg.localContinuity < 0.7 ? 0.012 : 0.001);
  const a1 = (index + 1) * arcSpan - (seg.localContinuity < 0.7 ? 0.012 : 0.001);

  const radialHalf = (0.14 + cov * 0.16) * (1 - seg.voidFraction * 0.22);
  const midR = (RING_INNER + RING_OUTER) * 0.5 + Math.sin(index * 1.9) * 0.05;
  const rIn = midR - radialHalf * (0.85 + 0.25 * Math.cos(index * 2.3));
  const rOut = midR + radialHalf * (0.85 + 0.3 * Math.sin(index * 3.1));
  const halfH = 0.038 + cov * 0.068 * (0.65 + 0.35 * seg.ribStrength);

  const subSteps = 4;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= subSteps; s++) {
    const f = s / subSteps;
    const ang = a0 + (a1 - a0) * f;
    const wobble = 1 + 0.04 * Math.sin(ang * 7 + index);
    const ri = rIn * wobble;
    const ro = rOut * wobble;
    const c = Math.cos(ang);
    const sn = Math.sin(ang);

    // 4 vertices per cross-section slice: inner-top, outer-top, outer-bottom, inner-bottom
    positions.push(
      ri * c, halfH, ri * sn,
      ro * c, halfH * 0.92, ro * sn,
      ro * c, -halfH * 0.92, ro * sn,
      ri * c, -halfH, ri * sn
    );
  }

  for (let s = 0; s < subSteps; s++) {
    const b0 = s * 4;
    const b1 = (s + 1) * 4;
    // Top face
    indices.push(b0, b1, b1 + 1, b0, b1 + 1, b0 + 1);
    // Outer rim
    indices.push(b0 + 1, b1 + 1, b1 + 2, b0 + 1, b1 + 2, b0 + 2);
    // Bottom face
    indices.push(b0 + 2, b1 + 2, b1 + 3, b0 + 2, b1 + 3, b0 + 3);
    // Inner rim
    indices.push(b0 + 3, b1 + 3, b1, b0 + 3, b1, b0);
  }

  // End caps so gaps / open seam breaches read cleanly as jagged fractured faces
  indices.push(0, 1, 2, 0, 2, 3);
  const last = subSteps * 4;
  indices.push(last, last + 2, last + 1, last, last + 3, last + 2);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function getSegmentMaterialColor(seg: RingSegmentState, isHighlighted: boolean): THREE.Color {
  if (isHighlighted) {
    return new THREE.Color('#c76b38');
  }
  // Early molten slurry -> deep arterial crimson -> cooled vitrified black-maroon glass
  const cool = seg.crustSolidification;
  const fragile = seg.structuralIntegrity < 0.52 && seg.shapedMaterial > 3;
  if (fragile) {
    // Case E: unstabilized void-ridden porous pale maroon crust
    return new THREE.Color('#734243');
  }
  const r = Math.round(145 * (1 - cool * 0.45) + 86 * (cool * 0.45));
  const g = Math.round(30 * (1 - cool * 0.5) + 14 * (cool * 0.5));
  const b = Math.round(28 * (1 - cool * 0.45) + 17 * (cool * 0.45));
  return new THREE.Color(`rgb(${r},${g},${b})`);
}

export const PlanetRingScene: React.FC<PlanetRingSceneProps> = ({
  simState,
  planetGrid,
  preset,
  chapterProgress = 0,
  selectedSectorIndex = null,
  selectedRegionIndex = null,
  lightAzimuthDeg = 42,
  sectionCutAngleDeg = 90,
  onSelectSector,
  onSelectRegion,
  onInspectPacket,
  reducedMotion = false,
  labelOverlay,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Refs for latest props inside Three animation loop
  const propsRef = useRef({
    simState,
    planetGrid,
    preset,
    chapterProgress,
    selectedSectorIndex,
    selectedRegionIndex,
    lightAzimuthDeg,
    sectionCutAngleDeg,
    reducedMotion,
    onSelectSector,
    onSelectRegion,
    onInspectPacket,
  });
  propsRef.current = {
    simState,
    planetGrid,
    preset,
    chapterProgress,
    selectedSectorIndex,
    selectedRegionIndex,
    lightAzimuthDeg,
    sectionCutAngleDeg,
    reducedMotion,
    onSelectSector,
    onSelectRegion,
    onInspectPacket,
  };

  // Three.js scene setup (mounts once, updates imperatively)
  useEffect(() => {
    const host = containerRef.current;
    if (!host || webglFailed) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor('#171513', 1);
    host.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 4 / 3, 0.1, 100);
    const toonGradient = createToonGradientTexture();

    // External Sun Light ONLY (Blood Ring never generates internal magical illumination)
    const dirLight = new THREE.DirectionalLight('#fff2da', 1.9);
    dirLight.position.set(5, 4, 5);
    scene.add(dirLight);
    const ambLight = new THREE.AmbientLight('#5a5449', 0.65);
    scene.add(ambLight);

    // Subtle period sky backdrop spheres / stars (never bright sci-fi neon)
    const starPositions: number[] = [];
    for (let i = 0; i < 160; i++) {
      const theta = (i * 2.39996) % (Math.PI * 2);
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 160);
      const rad = 28;
      starPositions.push(
        rad * Math.sin(phi) * Math.cos(theta),
        rad * Math.cos(phi),
        rad * Math.sin(phi) * Math.sin(theta)
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: '#c4b89d', size: 0.11, transparent: true, opacity: 0.48 });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Planet Globe with dynamic canvas texture
    const planetTexCanvas = document.createElement('canvas');
    planetTexCanvas.width = 256;
    planetTexCanvas.height = 128;
    const planetTex = new THREE.CanvasTexture(planetTexCanvas);
    planetTex.magFilter = THREE.NearestFilter;

    const planetMat = new THREE.MeshToonMaterial({
      map: planetTex,
      gradientMap: toonGradient,
    });
    const planetMesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS, 36, 24), planetMat);
    scene.add(planetMesh);

    // Thin pale atmospheric rim
    const atmoMesh = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_RADIUS * 1.045, 32, 20),
      new THREE.MeshBasicMaterial({
        color: '#9aaea8',
        transparent: true,
        opacity: 0.14,
        side: THREE.BackSide,
      })
    );
    scene.add(atmoMesh);

    // Dynamic Groups for Ring Segments, Loose Clot Debris, Extrusion Streams, Section Cut Plane
    const segmentsGroup = new THREE.Group();
    const debrisGroup = new THREE.Group();
    const packetsGroup = new THREE.Group();
    scene.add(segmentsGroup);
    scene.add(debrisGroup);
    scene.add(packetsGroup);

    // Lesson 5 Movable Section Plane marker
    const cutPlaneMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.56),
      new THREE.MeshBasicMaterial({
        color: '#e7dcc3',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      })
    );
    cutPlaneMesh.visible = false;
    scene.add(cutPlaneMesh);

    // Surface foreground silhouette for Lesson 3 start & Conclusion Surface Sky
    const groundRidge = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.6, 0.6, 28),
      new THREE.MeshToonMaterial({ color: '#272623', gradientMap: toonGradient })
    );
    groundRidge.visible = false;
    scene.add(groundRidge);

    // Surface Ringthroat spire silhouette anchored onto planet equator when extruding
    const ringthroatSpire = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.34, 8),
      new THREE.MeshToonMaterial({ color: '#354849', gradientMap: toonGradient })
    );
    ringthroatSpire.position.set(PLANET_RADIUS * 0.92, 0.02, PLANET_RADIUS * 0.38);
    ringthroatSpire.rotation.z = -Math.PI / 2;
    ringthroatSpire.rotation.y = Math.atan2(0.38, 0.92);
    ringthroatSpire.visible = false;
    scene.add(ringthroatSpire);

    // Resize observer
    const updateSize = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        renderer.setSize(rect.width, rect.height, false);
        camera.aspect = rect.width / rect.height;
        camera.updateProjectionMatrix();
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(host);

    // Click handler for selecting ring segments or planetary sectors
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const pktHits = raycaster.intersectObjects(packetsGroup.children, false);
      if (pktHits.length > 0 && pktHits[0].object.userData?.packetId) {
        propsRef.current.onInspectPacket?.(
          pktHits[0].object.userData.packetId,
          pktHits[0].object.userData.batchId
        );
        return;
      }

      const segHits = raycaster.intersectObjects(segmentsGroup.children, false);
      if (segHits.length > 0 && typeof segHits[0].object.userData?.segmentIndex === 'number') {
        propsRef.current.onSelectSector?.(segHits[0].object.userData.segmentIndex);
        return;
      }

      const planetHits = raycaster.intersectObject(planetMesh, false);
      if (planetHits.length > 0 && planetHits[0].uv) {
        const regIdx = Math.min(5, Math.floor(planetHits[0].uv.x * 6));
        propsRef.current.onSelectRegion?.(regIdx);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    let lastHash = '';
    let lastSelectedSector: number | null | undefined = undefined;
    let lastSelectedRegion: number | null | undefined = undefined;
    let rafId = 0;

    const rebuildSceneGeometry = (st: SimulationState, grid: PlanetGrid, selSec: number | null | undefined, selReg: number | null | undefined) => {
      paintPlanetTextureCanvas(planetTexCanvas, grid, selReg, st.params.isCanonicalWorld);
      planetTex.needsUpdate = true;

      // Clear previous dynamic children and dispose geometries cleanly
      while (segmentsGroup.children.length > 0) {
        const m = segmentsGroup.children.pop() as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      while (debrisGroup.children.length > 0) {
        const m = debrisGroup.children.pop() as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      while (packetsGroup.children.length > 0) {
        const m = packetsGroup.children.pop() as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }

      // Build 36 per-segment ring meshes directly from state (ZERO pre-built torus!)
      const nSeg = st.segments.length;
      st.segments.forEach((seg, idx) => {
        const geom = buildSegmentArcGeometry(seg, idx, nSeg);
        if (geom) {
          const isHL = selSec === idx;
          const mat = new THREE.MeshToonMaterial({
            color: getSegmentMaterialColor(seg, isHL),
            gradientMap: toonGradient,
          });
          const mesh = new THREE.Mesh(geom, mat);
          mesh.userData = { segmentIndex: idx };
          segmentsGroup.add(mesh);
        }

        // Loose orbital debris chunks (prominent in Lesson 3 & Case C!)
        const looseCount = Math.min(8, Math.floor(seg.looseMaterial * 1.4));
        for (let k = 0; k < looseCount; k++) {
          const ang =
            ((idx + (k + 0.5) / Math.max(1, looseCount)) / nSeg) * Math.PI * 2;
          const rad = 2.52 + ((k * 37 + idx * 13) % 10) * 0.09;
          const yOff = (((idx * 17 + k * 29) % 10) - 4.5) * 0.045;
          const chunk = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.036 + ((k + idx) % 3) * 0.012, 0),
            new THREE.MeshToonMaterial({
              color: '#7c201e',
              gradientMap: toonGradient,
            })
          );
          chunk.position.set(Math.cos(ang) * rad, yOff, Math.sin(ang) * rad);
          chunk.rotation.set(k * 0.8, idx * 0.5, k * 0.3);
          debrisGroup.add(chunk);
        }
      });

      // Build active Ringthroat atmospheric extrusion streams & rising packets
      st.ringthroat.packets.forEach((pkt) => {
        const rad = PLANET_RADIUS + 0.08 + pkt.altitude * (RING_INNER - PLANET_RADIUS);
        const y = Math.sin(pkt.azimuthRad * 2) * 0.14 * (1 - pkt.altitude);
        const clot = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.055 + pkt.mass * 0.012, 0),
          new THREE.MeshToonMaterial({
            color: pkt.dragGlow > 0.6 ? '#b83c26' : '#85181a',
            gradientMap: toonGradient,
          })
        );
        clot.position.set(Math.cos(pkt.azimuthRad) * rad, y, Math.sin(pkt.azimuthRad) * rad);
        clot.userData = { packetId: pkt.id, batchId: pkt.batchId };
        packetsGroup.add(clot);
      });

      // Braided red-black composite extrusion plume curves while Ringthroat is actively lifting
      if (st.ringthroat.isActive && st.ringthroat.packets.length > 0) {
        const baseAz = st.ringthroat.packets[0].azimuthRad;
        for (let strand = 0; strand < 2; strand++) {
          const pts: THREE.Vector3[] = [];
          for (let k = 0; k <= 8; k++) {
            const alt = k / 8;
            const r = PLANET_RADIUS + 0.12 + alt * (RING_INNER - PLANET_RADIUS);
            const twist = baseAz + alt * 0.42 + (strand === 0 ? 0.03 : -0.03) * Math.sin(alt * Math.PI * 3);
            const y = Math.sin(alt * Math.PI * 2 + strand * 1.6) * 0.06;
            pts.push(new THREE.Vector3(Math.cos(twist) * r, y, Math.sin(twist) * r));
          }
          const curve = new THREE.CatmullRomCurve3(pts);
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 14, strand === 0 ? 0.028 : 0.018, 5, false),
            new THREE.MeshToonMaterial({
              color: strand === 0 ? '#7b181b' : '#260809',
              gradientMap: toonGradient,
            })
          );
          packetsGroup.add(tube);
        }
      }
    };

    let spinAngle = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const {
        simState: st,
        planetGrid: grid,
        preset: p,
        chapterProgress: prog,
        selectedSectorIndex: selSec,
        selectedRegionIndex: selReg,
        lightAzimuthDeg: lightDeg,
        sectionCutAngleDeg: cutDeg,
        reducedMotion: rm,
      } = propsRef.current;

      if (
        st.stateHash !== lastHash ||
        selSec !== lastSelectedSector ||
        selReg !== lastSelectedRegion
      ) {
        lastHash = st.stateHash;
        lastSelectedSector = selSec;
        lastSelectedRegion = selReg;
        rebuildSceneGeometry(st, grid, selSec, selReg);
      }

      // External solar light direction (Blood Ring only reflects external light!)
      const lRad = (lightDeg * Math.PI) / 180;
      dirLight.position.set(Math.cos(lRad) * 6.5, 3.2, Math.sin(lRad) * 6.5);

      if (!rm) {
        spinAngle += 0.0022;
      }

      planetMesh.rotation.y = spinAngle * 0.65;
      segmentsGroup.rotation.y = spinAngle * 0.25;
      debrisGroup.rotation.y = spinAngle * 0.35;
      packetsGroup.rotation.y = spinAngle * 0.25;

      // Preset Camera Choreography
      groundRidge.visible = false;
      cutPlaneMesh.visible = false;
      planetMesh.visible = true;
      atmoMesh.visible = true;
      ringthroatSpire.visible = st.ringthroat.isActive && p !== 'conclusion-surface-sky';

      if (p === 'ascent-trajectory') {
        // Continuous Lesson 3 ascent: surface Ringthroat corridor (r=2.45) -> upper atmosphere -> equatorial orbit
        const ease = prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;
        const camX = THREE.MathUtils.lerp(1.98, 3.8, ease);
        const camY = THREE.MathUtils.lerp(0.38, 2.55, ease);
        const camZ = THREE.MathUtils.lerp(1.42, 5.45, ease);
        camera.position.set(camX, camY, camZ);
        camera.lookAt(
          THREE.MathUtils.lerp(0.92, 0, ease),
          THREE.MathUtils.lerp(0.12, 0, ease),
          0
        );
      } else if (p === 'lesson4-seam-focus') {
        // Focus directly on seam breach sector 18 (pi radians)
        camera.position.set(-4.35, 2.35, 3.35);
        camera.lookAt(-1.1, 0, 0.2);
      } else if (p === 'lesson5-closeup') {
        const cutRad = (cutDeg * Math.PI) / 180 + spinAngle * 0.25;
        const rMid = (RING_INNER + RING_OUTER) * 0.5;
        cutPlaneMesh.visible = true;
        cutPlaneMesh.position.set(Math.cos(cutRad) * rMid, 0, Math.sin(cutRad) * rMid);
        cutPlaneMesh.rotation.y = -cutRad + Math.PI / 2;
        camera.position.set(
          Math.cos(cutRad + 0.38) * 4.5,
          1.38,
          Math.sin(cutRad + 0.38) * 4.5
        );
        camera.lookAt(Math.cos(cutRad) * rMid, 0, Math.sin(cutRad) * rMid);
      } else if (p === 'conclusion-surface-sky') {
        // Surface camera standing on Fallenstar Prime looking up beneath the immense irregular crimson band!
        planetMesh.visible = false;
        atmoMesh.visible = false;
        groundRidge.visible = true;
        groundRidge.position.set(0, -1.85, 0);
        camera.position.set(0.3, -1.12, 1.32);
        camera.lookAt(0.15, 0.92, -2.55);
      } else if (p === 'lesson6-forensic') {
        camera.position.set(0, 4.65, 5.85);
        camera.lookAt(0, 0, 0);
      } else {
        // 'inventory-orbit' / 'lesson4-equatorial'
        camera.position.set(0, 3.45, 6.25);
        camera.lookAt(0, 0, 0);
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      planetTex.dispose();
      toonGradient.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [webglFailed]);

  // Deterministic 2D Canvas fallback if WebGL is unavailable in headless/sandbox environments
  useEffect(() => {
    if (!webglFailed || !fallbackCanvasRef.current) return;
    const canvas = fallbackCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = preset === 'conclusion-surface-sky' ? '#8c8370' : '#171513';
    ctx.fillRect(0, 0, w, h);

    if (preset === 'conclusion-surface-sky') {
      // Muted daytime horizon + immense overhead irregular vitrified crimson arch
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#4d5855');
      grad.addColorStop(0.68, '#a69a82');
      grad.addColorStop(1, '#2a2621');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.92, w * 0.65, h * 0.72, -0.08, Math.PI * 1.05, Math.PI * 1.95);
      ctx.lineWidth = 42;
      ctx.strokeStyle = '#6c1417';
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#bc7036';
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#211e1a';
      ctx.fillRect(0, h * 0.74, w, h * 0.26);
      return;
    }

    const cx = w * 0.5;
    const cy = h * 0.52;
    const planetR = Math.min(w, h) * 0.21;
    const ringRx = planetR * 1.85;
    const ringRy = planetR * 0.56;

    // Back half of 36 ring segments
    const drawHalf = (front: boolean) => {
      simState.segments.forEach((seg, i) => {
        const a0 = (i / simState.segments.length) * Math.PI * 2;
        const a1 = ((i + 1) / simState.segments.length) * Math.PI * 2;
        const mid = (a0 + a1) * 0.5;
        const isFront = Math.sin(mid) >= 0;
        if (isFront !== front) return;
        const cov = Math.min(1, seg.shapedMaterial / Math.max(0.01, seg.targetMaterial));
        if (cov < 0.03) return;
        ctx.beginPath();
        ctx.ellipse(cx, cy, ringRx, ringRy, 0, a0, a1);
        ctx.lineWidth = 5 + cov * 9;
        ctx.strokeStyle =
          selectedSectorIndex === i
            ? '#c76b38'
            : seg.structuralIntegrity < 0.52 && seg.shapedMaterial > 3
              ? '#734243'
              : '#7b181b';
        ctx.stroke();
      });
    };

    drawHalf(false);

    // Planet disk colored from mean depletion
    const meanDep =
      1 -
      simState.sourceTotals.totalHarvestableMass /
        Math.max(1, simState.initialConvertibleMass);
    ctx.beginPath();
    ctx.arc(cx, cy, planetR, 0, Math.PI * 2);
    ctx.fillStyle = simState.params.isCanonicalWorld ? '#3c5957' : '#525750';
    ctx.fill();
    if (meanDep > 0.02) {
      ctx.fillStyle = `rgba(170, 146, 118, ${Math.min(0.7, meanDep * 0.85)})`;
      ctx.beginPath();
      ctx.arc(cx - planetR * 0.18, cy, planetR * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#9aaea8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Active extrusion dots
    simState.ringthroat.packets.forEach((pkt) => {
      const r = planetR + pkt.altitude * (ringRx - planetR);
      const x = cx + Math.cos(pkt.azimuthRad) * r;
      const y = cy + Math.sin(pkt.azimuthRad) * r * 0.35;
      ctx.fillStyle = '#a42823';
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    drawHalf(true);
  }, [webglFailed, simState, preset, selectedSectorIndex]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {!webglFailed ? (
        <div
          ref={containerRef}
          style={{ width: '100%', height: '100%', cursor: onSelectSector || onSelectRegion ? 'crosshair' : 'default' }}
          aria-label="Cel-shaded simulation viewport"
        />
      ) : (
        <canvas
          ref={fallbackCanvasRef}
          width={640}
          height={480}
          style={{ width: '100%', height: '100%', display: 'block' }}
        />
      )}

      {labelOverlay && (
        <div
          style={{
            position: 'absolute',
            left: 10,
            bottom: 10,
            background: 'rgba(20, 18, 15, 0.86)',
            border: '1px solid #8a7347',
            padding: '4px 8px',
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            letterSpacing: '0.06em',
            color: '#e7dcc3',
            pointerEvents: 'none',
          }}
        >
          {labelOverlay}
        </div>
      )}
    </div>
  );
};
