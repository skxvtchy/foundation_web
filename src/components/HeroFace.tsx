"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { CANONICAL_VERTICES, FACE_TRIANGLES } from "@/lib/face/topology";

/** An animated wireframe face being "scanned", built from the canonical face mesh. */
export default function HeroFace() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 0, 4.2);

    const n = CANONICAL_VERTICES.length / 3;
    const positions = new Float32Array(CANONICAL_VERTICES.length);
    for (let i = 0; i < CANONICAL_VERTICES.length; i++) positions[i] = CANONICAL_VERTICES[i] / 15.5;
    // Centre the face on its bounding box.
    const box = new THREE.Box3().setFromArray(positions);
    const center = box.getCenter(new THREE.Vector3());
    for (let i = 0; i < n; i++) {
      positions[i * 3] -= center.x;
      positions[i * 3 + 1] -= center.y;
      positions[i * 3 + 2] -= center.z;
    }

    const edgeSet = new Set<number>();
    const edgeIdx: number[] = [];
    for (let t = 0; t < FACE_TRIANGLES.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = FACE_TRIANGLES[t + e];
        const b = FACE_TRIANGLES[t + ((e + 1) % 3)];
        const key = a < b ? a * n + b : b * n + a;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          edgeIdx.push(a, b);
        }
      }
    }

    const group = new THREE.Group();
    scene.add(group);

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    lineGeo.setIndex(edgeIdx);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xc4576b, transparent: true, opacity: 0.22 });
    group.add(new THREE.LineSegments(lineGeo, lineMat));

    const colors = new Float32Array(n * 3);
    const pointGeo = new THREE.BufferGeometry();
    pointGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    pointGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const pointMat = new THREE.PointsMaterial({
      size: 0.026,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      sizeAttenuation: true,
    });
    group.add(new THREE.Points(pointGeo, pointMat));

    // Scan bar.
    const barGeo = new THREE.PlaneGeometry(1.5, 0.006);
    const barMat = new THREE.MeshBasicMaterial({ color: 0xe88aa0, transparent: true, opacity: 0.85 });
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.z = 0.6;
    scene.add(bar);

    const base = new THREE.Color(0x8a6b66);
    const hot = new THREE.Color(0xff8fa8);
    const tmp = new THREE.Color();
    const minY = box.min.y - center.y;
    const maxY = box.max.y - center.y;

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const t = reduceMotion ? 2.2 : (now - start) / 1000;
      group.rotation.y = Math.sin(t * 0.45) * 0.55;
      group.rotation.x = Math.sin(t * 0.3) * 0.06;
      const phase = (t % 3.2) / 3.2;
      const scanY = maxY - phase * (maxY - minY) * 1.15;
      bar.position.y = scanY;
      barMat.opacity = phase > 0.95 ? 0 : 0.8;
      for (let i = 0; i < n; i++) {
        const y = positions[i * 3 + 1];
        const d = Math.abs(y - scanY);
        const glow = Math.max(0, 1 - d / 0.12);
        const passed = y > scanY ? 0.35 : 0;
        tmp.copy(base).lerp(hot, Math.min(1, glow + passed));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      pointGeo.attributes.color.needsUpdate = true;
      renderer.render(scene, camera);
      if (!reduceMotion) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      lineGeo.dispose();
      pointGeo.dispose();
      barGeo.dispose();
      lineMat.dispose();
      pointMat.dispose();
      barMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={hostRef} className="hero-face" aria-hidden="true" />;
}
