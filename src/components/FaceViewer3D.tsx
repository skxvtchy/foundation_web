"use client";

import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { FaceScan } from "@/lib/face/capture";
import { buildFaceMesh } from "@/lib/face/mesh";
import type { MakeupRenderer } from "@/lib/makeup/render";

export interface ViewerApi {
  snapshot: () => string;
  resetView: () => void;
}

export interface PaintHandlers {
  begin: (u: number, v: number) => void;
  move: (u: number, v: number) => void;
  end: () => void;
}

interface Props {
  scan: FaceScan;
  renderer: MakeupRenderer;
  wireframe: boolean;
  compare: boolean;
  brush: { active: boolean; size: number };
  paint: PaintHandlers;
  apiRef: RefObject<ViewerApi | null>;
}

const HOME = new THREE.Vector3(0, 0.02, 3.05);

/** The scanned face as a rotatable 3D model, textured with the made-up photo. */
export default function FaceViewer3D({ scan, renderer, wireframe, compare, brush, paint, apiRef }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const state = useRef({ wireframe, compare, brush, paint });

  useEffect(() => {
    state.current = { wireframe, compare, brush, paint };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = 1.0;
    host.appendChild(gl.domElement);
    gl.domElement.className = "viewer-canvas";

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 50);
    camera.position.copy(HOME);

    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.5;
    controls.maxDistance = 5;
    controls.minAzimuthAngle = -1.3;
    controls.maxAzimuthAngle = 1.3;
    controls.minPolarAngle = 0.95;
    controls.maxPolarAngle = 2.2;
    controls.rotateSpeed = 0.7;

    // Lights: soft key from upper left, cool fill, warm rim.
    scene.add(new THREE.HemisphereLight(0xfff4ee, 0x6b4a44, 0.3));
    const key = new THREE.DirectionalLight(0xffffff, 0.75);
    key.position.set(-1.6, 1.8, 3);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.18);
    fill.position.set(2.2, 0.2, 2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffd2c4, 0.45);
    rim.position.set(0.5, 1.2, -3);
    scene.add(rim);

    // Geometry.
    const data = buildFaceMesh(scan.landmarks, 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(data.uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geo.computeVertexNormals();
    const rgba = new Float32Array(data.edgeFade.length * 4).fill(1);
    data.edgeFade.forEach((a, i) => (rgba[i * 4 + 3] = a));
    geo.setAttribute("color", new THREE.BufferAttribute(rgba, 4));

    const makeupTex = new THREE.CanvasTexture(renderer.output);
    const baseTex = new THREE.CanvasTexture(renderer.base);
    const roughTex = new THREE.CanvasTexture(renderer.roughness);
    for (const t of [makeupTex, baseTex]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = gl.capabilities.getMaxAnisotropy();
    }
    roughTex.colorSpace = THREE.NoColorSpace;

    const skin = new THREE.MeshStandardMaterial({
      map: makeupTex,
      emissive: 0xffffff,
      emissiveMap: makeupTex,
      // The photo already holds real lighting: show most of it as-is, and let
      // the lights add only gentle modelling as the head turns.
      emissiveIntensity: 0.42,
      roughness: 1,
      roughnessMap: roughTex,
      metalness: 0,
      envMapIntensity: 0.22,
      vertexColors: true,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const back = new THREE.MeshStandardMaterial({ color: 0x3b2925, roughness: 0.95, side: THREE.BackSide });

    const pivot = new THREE.Group();
    scene.add(pivot);
    const face = new THREE.Mesh(geo, skin);
    const shell = new THREE.Mesh(geo, back);
    pivot.add(face, shell);

    // Wireframe from the raw landmark mesh.
    const edgeIdx: number[] = [];
    const seen = new Set<number>();
    const n = data.rawPositions.length / 3;
    for (let t = 0; t < data.rawIndices.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = data.rawIndices[t + e];
        const b = data.rawIndices[t + ((e + 1) % 3)];
        const k = a < b ? a * n + b : b * n + a;
        if (!seen.has(k)) {
          seen.add(k);
          edgeIdx.push(a, b);
        }
      }
    }
    const wirePos = data.rawPositions.slice();
    for (let i = 2; i < wirePos.length; i += 3) wirePos[i] += 0.004;
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute("position", new THREE.BufferAttribute(wirePos, 3));
    wireGeo.setIndex(edgeIdx);
    const wireMat = new THREE.LineBasicMaterial({ color: 0xffb3c4, transparent: true, opacity: 0, depthWrite: false });
    const wire = new THREE.LineSegments(wireGeo, wireMat);
    pivot.add(wire);

    // Brush cursor.
    const cursorGeo = new THREE.RingGeometry(0.47, 0.5, 48);
    const cursorMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    const cursor = new THREE.Mesh(cursorGeo, cursorMat);
    cursor.visible = false;
    cursor.renderOrder = 10;
    scene.add(cursor);

    const sizes = new Map<THREE.Texture, string>();
    const refresh = (t: THREE.Texture, c: HTMLCanvasElement) => {
      const size = `${c.width}x${c.height}`;
      // GPU textures are immutable in size: reallocate if the canvas was resized.
      if (sizes.has(t) && sizes.get(t) !== size) t.dispose();
      sizes.set(t, size);
      t.needsUpdate = true;
    };
    const unsubscribe = renderer.subscribe(() => {
      refresh(makeupTex, renderer.output);
      refresh(roughTex, renderer.roughness);
      // The bare photo only changes with a new scan; re-upload only if resized.
      if (sizes.get(baseTex) !== `${renderer.base.width}x${renderer.base.height}`) refresh(baseTex, renderer.base);
    });
    refresh(makeupTex, renderer.output);
    refresh(roughTex, renderer.roughness);
    refresh(baseTex, renderer.base);

    // Sizing.
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      gl.setSize(w, h, false);
      camera.aspect = w / h;
      // Keep the whole face in frame on tall, narrow screens.
      camera.position.setLength(HOME.length() * Math.max(1, 0.85 / camera.aspect));
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // Painting.
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let painting = false;
    let touched = false;
    const hit = (ev: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(face, false);
      return hits[0];
    };
    const placeCursor = (h: THREE.Intersection | undefined) => {
      const { brush } = state.current;
      if (!h || !brush.active || !h.face) {
        cursor.visible = false;
        return;
      }
      cursor.visible = true;
      const normal = h.face.normal.clone().transformDirection(face.matrixWorld);
      cursor.position.copy(h.point).addScaledVector(normal, 0.01);
      cursor.lookAt(h.point.clone().add(normal));
      cursor.scale.setScalar(Math.max(0.01, brush.size));
    };
    const onDown = (ev: PointerEvent) => {
      touched = true;
      if (!state.current.brush.active) return;
      const h = hit(ev);
      if (!h?.uv) return;
      painting = true;
      gl.domElement.setPointerCapture(ev.pointerId);
      state.current.paint.begin(h.uv.x, 1 - h.uv.y);
    };
    const onMove = (ev: PointerEvent) => {
      if (!state.current.brush.active) {
        cursor.visible = false;
        return;
      }
      const h = hit(ev);
      placeCursor(h);
      if (painting && h?.uv) state.current.paint.move(h.uv.x, 1 - h.uv.y);
    };
    const onUp = () => {
      if (!painting) return;
      painting = false;
      state.current.paint.end();
    };
    const onLeave = () => {
      cursor.visible = false;
    };
    gl.domElement.addEventListener("pointerdown", onDown);
    gl.domElement.addEventListener("pointermove", onMove);
    gl.domElement.addEventListener("pointerup", onUp);
    gl.domElement.addEventListener("pointercancel", onUp);
    gl.domElement.addEventListener("pointerleave", onLeave);
    controls.addEventListener("start", () => {
      touched = true;
    });

    apiRef.current = {
      snapshot: () => {
        gl.render(scene, camera);
        return gl.domElement.toDataURL("image/png");
      },
      resetView: () => {
        camera.position.copy(HOME);
        controls.target.set(0, 0, 0);
        resize();
        controls.update();
      },
    };

    // Animation: the mesh "inflates" out of the scan, wireframe first.
    const start = performance.now();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const t = reduceMotion ? 10 : (now - start) / 1000;
      const { wireframe, compare, brush } = state.current;

      const grow = Math.min(1, t / 1.4);
      const ease = 1 - Math.pow(1 - grow, 3);
      pivot.scale.set(1, 1, 0.08 + ease * 0.92);
      const revealWire = t < 2.2 ? Math.max(0, 1 - Math.max(0, t - 1.2)) : 0;
      wireMat.opacity = Math.max(wireframe ? 0.5 : 0, revealWire * 0.8);
      wire.visible = wireMat.opacity > 0.01;
      skin.opacity = 1;

      // A gentle sway until the user takes over.
      pivot.rotation.y = touched ? pivot.rotation.y * 0.9 : Math.sin(t * 0.6) * 0.32 * Math.min(1, t / 2);

      const wantMap = compare ? baseTex : makeupTex;
      if (skin.map !== wantMap) {
        skin.map = wantMap;
        skin.emissiveMap = wantMap;
        skin.roughnessMap = compare ? null : roughTex;
        skin.roughness = compare ? ROUGH_PLAIN : 1;
        skin.needsUpdate = true;
      }
      controls.enabled = !brush.active;
      if (!brush.active) cursor.visible = false;
      controls.update();
      gl.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      unsubscribe();
      ro.disconnect();
      controls.dispose();
      gl.domElement.removeEventListener("pointerdown", onDown);
      gl.domElement.removeEventListener("pointermove", onMove);
      gl.domElement.removeEventListener("pointerup", onUp);
      gl.domElement.removeEventListener("pointercancel", onUp);
      gl.domElement.removeEventListener("pointerleave", onLeave);
      for (const d of [geo, wireGeo, cursorGeo, skin, back, wireMat, cursorMat, makeupTex, baseTex, roughTex, envTex])
        d.dispose();
      pmrem.dispose();
      gl.dispose();
      gl.domElement.remove();
      apiRef.current = null;
    };
  }, [scan, renderer, apiRef]);

  return <div ref={hostRef} className={`viewer ${brush.active ? "painting" : ""}`} />;
}

const ROUGH_PLAIN = 0.72;
