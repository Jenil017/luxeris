import { useEffect, useRef, useState } from "react";

/**
 * Decorative three.js layer for the home hero: glossy pomegranate arils
 * drifting in depth, nudged by pointer and scroll.
 *
 * Progressive by design — three.js is loaded only in the browser, after the
 * page is idle, and never on reduced-motion, data-saver or low-memory devices.
 * Without it the hero is complete; this only adds atmosphere.
 */
export default function HeroSeeds({ className = "" }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !shouldAnimate()) return;

    let cleanup: (() => void) | undefined;
    let cancelled = false;
    const start = () =>
      startScene(host, () => setReady(true)).then((stop) => {
        if (cancelled) stop();
        else cleanup = stop;
      });

    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(() => void start(), { timeout: 2500 })
      : window.setTimeout(() => void start(), 1200);

    return () => {
      cancelled = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      cleanup?.();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden
      className={`pointer-events-none transition-opacity duration-[1600ms] ease-out ${
        ready ? "opacity-100" : "opacity-0"
      } ${className}`}
    />
  );
}

function shouldAnimate(): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  if (nav.connection?.saveData) return false;
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 4) return false;
  return true;
}

async function startScene(host: HTMLDivElement, onFirstFrame: () => void): Promise<() => void> {
  const THREE = await import("three");
  const [{ RoomEnvironment }, { mergeVertices }] = await Promise.all([
    import("three/addons/environments/RoomEnvironment.js"),
    import("three/addons/utils/BufferGeometryUtils.js"),
  ]);

  let renderer: InstanceType<typeof THREE.WebGLRenderer>;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    return () => {}; // no WebGL: the static hero stands on its own
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Far seeds melt into the page colour, which reads as depth.
  scene.fog = new THREE.Fog(0xfdfafa, 12, 26);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envMap;

  const FOV = 40;
  const CAM_Z = 14;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.set(0, 0, CAM_Z);

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(4, 6, 8);
  scene.add(key);

  // An aril: a smooth teardrop, wider at the base. mergeVertices welds the
  // icosahedron's faces so normals are smooth instead of faceted.
  const geometry = mergeVertices(new THREE.IcosahedronGeometry(1, 4));
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const taper = 1 - Math.max(0, y) * 0.32;
    pos.setXYZ(i, pos.getX(i) * 0.78 * taper, y * 1.18, pos.getZ(i) * 0.78 * taper);
  }
  geometry.computeVertexNormals();

  const material = new THREE.MeshPhysicalMaterial({
    color: 0xa30f28,
    roughness: 0.16,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    sheen: 0.4,
    sheenColor: new THREE.Color(0xff6b7f),
    emissive: new THREE.Color(0x3a0008),
    emissiveIntensity: 0.25,
  });

  const small = window.innerWidth < 768;
  const count = small ? 18 : 40;
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  scene.add(mesh);

  // Seeds live in screen space (u, v in -1..1) at a depth z, so the layout
  // holds at any aspect ratio. Near seeds stay out of the copy column; far
  // seeds may cross it because the fog keeps them faint.
  type Seed = {
    u: number;
    v: number;
    z: number;
    scale: number;
    speed: number;
    sway: number;
    phase: number;
    rx: number;
    ry: number;
    spin: number;
  };
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const nearU = (): number =>
    small
      ? Math.random() < 0.7
        ? rand(0.78, 1.15)
        : rand(-1.15, -0.88)
      : rand(0.08, 1.12);
  const makeSeed = (near: boolean): Seed => ({
    u: near ? nearU() : rand(-1.1, 1.1),
    v: rand(-1.2, 1.2),
    z: near ? rand(-3, 2) : rand(-12, -5),
    scale: near ? rand(0.22, 0.4) : rand(0.18, 0.3),
    speed: near ? rand(0.05, 0.11) : rand(0.025, 0.06),
    sway: rand(0.15, 0.45),
    phase: rand(0, Math.PI * 2),
    rx: rand(0, Math.PI * 2),
    ry: rand(0, Math.PI * 2),
    spin: rand(-0.35, 0.35),
  });
  const nearCount = small ? 7 : 16;
  const seeds: Seed[] = Array.from({ length: count }, (_, i) => makeSeed(i < nearCount));
  const halfHeightAt = (z: number) => Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * (CAM_Z - z);

  const dummy = new THREE.Object3D();
  const pointer = { x: 0, y: 0 };
  const onPointer = (e: PointerEvent) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });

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

  const timer = new THREE.Timer();
  timer.connect(document);
  let drewFirst = false;

  const animate = () => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = timer.getElapsed();
    const scroll = window.scrollY / window.innerHeight;

    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      s.v += s.speed * dt;
      if (s.v > 1.3) s.v = -1.3;
      s.rx += s.spin * dt;
      s.ry += s.spin * 0.7 * dt;
      const hh = halfHeightAt(s.z);
      dummy.position.set(
        s.u * hh * camera.aspect + Math.sin(t * s.sway + s.phase) * 0.25,
        (s.v + scroll * 0.6) * hh,
        s.z,
      );
      dummy.rotation.set(s.rx, s.ry, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    camera.position.x += (pointer.x * 0.6 - camera.position.x) * 0.04;
    camera.position.y += (-pointer.y * 0.4 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
    if (!drewFirst) {
      drewFirst = true;
      onFirstFrame();
    }
  };

  // Render only while the hero is on screen.
  const io = new IntersectionObserver(([entry]) => {
    renderer.setAnimationLoop(entry?.isIntersecting ? animate : null);
  });
  io.observe(host);

  return () => {
    io.disconnect();
    ro.disconnect();
    renderer.setAnimationLoop(null);
    window.removeEventListener("pointermove", onPointer);
    timer.dispose();
    geometry.dispose();
    material.dispose();
    envMap.dispose();
    pmrem.dispose();
    mesh.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
