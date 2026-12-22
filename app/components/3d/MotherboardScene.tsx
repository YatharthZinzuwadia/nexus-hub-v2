"use client";

/**
 * SYSTEM MAP — the original NexusHub motherboard, look unchanged:
 * reflective glass board, baked shadows, dust, glowing data packets with
 * their own lights, bloom + chromatic aberration + vignette, slow auto-orbit.
 *
 * What changed is only how it runs:
 * - Renders nothing while off screen or in a hidden tab, and only on demand
 *   under reduced motion or when paused.
 * - No allocations inside useFrame (vectors / quaternions are reused).
 * - Seeded layout, so the board is identical on every visit.
 * - The camera fits the whole board to any aspect ratio (phones included).
 * - Phones: a lighter reflector and no drag-rotate, so page scroll is never
 *   trapped by the canvas.
 *
 * And a few additions: the hovered module's cable lights up red and its
 * packet speeds up, and a soft red light follows the hovered chip.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  BakeShadows,
  Edges,
  Html,
  Instance,
  Instances,
  MeshReflectorMaterial,
  OrbitControls,
  PerformanceMonitor,
  Sparkles,
  useCursor,
} from "@react-three/drei";
import { Bloom, ChromaticAberration, EffectComposer, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";

/* -------------------------------------------------------------------------- */
/* Types & constants                                                          */
/* -------------------------------------------------------------------------- */

export interface BoardModule {
  id: string;
  label: string;
  screen: string;
  status: "online" | "idle" | "processing";
  /** Position on the board in percent (0–100) */
  position: { x: number; y: number };
}

interface MotherboardSceneProps {
  modules: BoardModule[];
  onNavigate: (screen: string) => void;
  hoveredModule: string | null;
  setHoveredModule: (id: string | null) => void;
  /** Phones: lighter reflector, no drag-rotate */
  compact?: boolean;
  /** Stop the auto-orbit and packets (the pause button) */
  paused?: boolean;
  /** Direction the camera looks from; the default is the original isometric view */
  view?: readonly [number, number, number];
}

const BOARD_WIDTH = 40;
const BOARD_HEIGHT = 28;
const RED = "#D81B1B";
const WHITE = "#E5E7EB";
const WIRE_IDLE = "#4B5563";
const BORDER = "#b91c1c";
const CENTRAL = "copilot";

const mapPosTo3D = (x: number, y: number) =>
  new THREE.Vector3((x / 100) * BOARD_WIDTH - BOARD_WIDTH / 2, 0.6, (y / 100) * BOARD_HEIGHT - BOARD_HEIGHT / 2);

/** Small deterministic PRNG so the component field never reshuffles. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------------------------------------------------- */
/* Cables                                                                     */
/* -------------------------------------------------------------------------- */

const createHardcorePath = (start: THREE.Vector3, end: THREE.Vector3) => {
  const rise = 3.5;
  const midX = (start.x + end.x) / 2;
  return new THREE.CatmullRomCurve3(
    [
      start.clone(),
      new THREE.Vector3(start.x, rise, start.z),
      new THREE.Vector3(midX, rise, start.z),
      new THREE.Vector3(midX, rise, end.z),
      new THREE.Vector3(end.x, rise, end.z),
      end.clone(),
    ],
    false,
    "centripetal",
    0.05,
  );
};

const UP = new THREE.Vector3(0, 1, 0);

function DataPacket({ path, speed, offset }: { path: THREE.CatmullRomCurve3; speed: number; offset: number }) {
  const ref = useRef<THREE.Mesh>(null);
  // Reused every frame: no garbage while animating
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), q: new THREE.Quaternion() }), []);
  const phase = useRef(offset);

  useFrame((_, delta) => {
    if (!ref.current) return;
    phase.current = (phase.current + delta * speed * 0.8) % 1;
    path.getPoint(phase.current, tmp.p);
    path.getTangent(phase.current, tmp.t).normalize();
    tmp.q.setFromUnitVectors(UP, tmp.t);
    ref.current.position.copy(tmp.p);
    ref.current.quaternion.copy(tmp.q);
  });

  return (
    <mesh ref={ref}>
      <boxGeometry args={[0.1, 0.1, 0.4]} />
      <meshBasicMaterial color={WHITE} toneMapped={false} />
      <pointLight distance={3} decay={2} color={RED} intensity={5} />
    </mesh>
  );
}

const WireBundle = memo(function WireBundle({
  start,
  end,
  active,
  hot,
  offset,
}: {
  start: THREE.Vector3;
  end: THREE.Vector3;
  active: boolean;
  /** The module at the far end is hovered */
  hot: boolean;
  offset: number;
}) {
  const curve = useMemo(() => createHardcorePath(start, end), [start, end]);
  const sheath = useMemo(() => new THREE.TubeGeometry(curve, 64, 0.08, 6, false), [curve]);
  const core = useMemo(() => new THREE.TubeGeometry(curve, 64, 0.03, 6, false), [curve]);
  useEffect(
    () => () => {
      sheath.dispose();
      core.dispose();
    },
    [sheath, core],
  );

  return (
    <group>
      <mesh geometry={sheath} castShadow receiveShadow>
        <meshStandardMaterial color={hot ? "#3a0d0d" : WIRE_IDLE} roughness={0.4} metalness={0.6} />
      </mesh>
      <mesh geometry={core}>
        <meshBasicMaterial
          color={hot ? RED : active ? WHITE : "#222"}
          transparent
          opacity={hot || active ? 1 : 0.2}
          toneMapped={false}
        />
      </mesh>
      {(active || hot) && <DataPacket path={curve} speed={hot ? 2.6 : 1.2} offset={offset} />}
    </group>
  );
});

/* -------------------------------------------------------------------------- */
/* Component field (instanced, seeded)                                        */
/* -------------------------------------------------------------------------- */

const InstancedCapacitors = memo(function InstancedCapacitors() {
  const data = useMemo(() => {
    const r = rng(11);
    const items: { pos: [number, number, number]; scale: number }[] = [];
    for (let i = 0; i < 40; i++) items.push({ pos: [-8 - (i % 5) * 0.5, 0.2, -6 - Math.floor(i / 5) * 0.5], scale: 1 });
    for (let i = 0; i < 40; i++) items.push({ pos: [8 + (i % 5) * 0.5, 0.2, -6 - Math.floor(i / 5) * 0.5], scale: 1 });
    for (let i = 0; i < 50; i++)
      items.push({ pos: [(r() - 0.5) * 30, 0.2, 10 + (r() - 0.5) * 4], scale: 0.8 + r() * 0.4 });
    return items;
  }, []);
  return (
    <Instances range={data.length}>
      <cylinderGeometry args={[0.15, 0.15, 0.4, 8]} />
      <meshStandardMaterial color="#333" metalness={0.8} roughness={0.2} />
      {data.map((d, i) => (
        <Instance key={i} position={d.pos} scale={d.scale} />
      ))}
    </Instances>
  );
});

const InstancedResistors = memo(function InstancedResistors() {
  const data = useMemo(() => {
    const r = rng(23);
    const items: { pos: [number, number, number]; rot: [number, number, number] }[] = [];
    for (let i = 0; i < 300; i++) {
      const x = (r() - 0.5) * 35;
      const z = (r() - 0.5) * 20;
      const flip = r() > 0.5;
      if (Math.abs(x) < 6 && Math.abs(z) < 6) continue;
      items.push({ pos: [x, 0.05, z], rot: [0, flip ? 0 : Math.PI / 2, 0] });
    }
    return items;
  }, []);
  return (
    <Instances range={data.length}>
      <boxGeometry args={[0.2, 0.1, 0.1]} />
      <meshStandardMaterial color="#111" metalness={0.5} roughness={0.5} />
      {data.map((d, i) => (
        <Instance key={i} position={d.pos} rotation={d.rot} />
      ))}
    </Instances>
  );
});

const InstancedChips = memo(function InstancedChips() {
  const data = useMemo(() => {
    const r = rng(37);
    const items: { pos: [number, number, number]; scale: number }[] = [];
    for (let i = 0; i < 60; i++) {
      const x = (r() - 0.5) * 36;
      const z = (r() - 0.5) * 24;
      const s = 0.5 + r();
      if (Math.abs(x) < 8 && Math.abs(z) < 8) continue;
      items.push({ pos: [x, 0.1, z], scale: s });
    }
    return items;
  }, []);
  return (
    <Instances range={data.length}>
      <boxGeometry args={[1, 0.2, 1]} />
      <meshStandardMaterial color="#080808" metalness={0.4} roughness={0.4} />
      {data.map((d, i) => (
        <Instance key={i} position={d.pos} scale={[d.scale, 1, d.scale]} />
      ))}
    </Instances>
  );
});

/* -------------------------------------------------------------------------- */
/* Hardware                                                                   */
/* -------------------------------------------------------------------------- */

const RAMBank = memo(function RAMBank({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {[-1.5, -0.5, 0.5, 1.5].map((offset, i) => (
        <group key={i} position={[offset * 0.6, 0.8, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.2, 1.6, 6]} />
            <meshStandardMaterial color="#222" metalness={0.7} roughness={0.3} />
            <Edges color={BORDER} threshold={20} />
          </mesh>
          <mesh position={[0, -0.7, 0]}>
            <boxGeometry args={[0.22, 0.2, 5.8]} />
            <meshStandardMaterial color="#D4AF37" metalness={1} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.82, 0]}>
            <boxGeometry args={[0.22, 0.05, 6]} />
            <meshStandardMaterial color={RED} />
          </mesh>
          {[-2, -1, 0, 1, 2].map((z, j) => (
            <mesh key={j} position={[0.12, 0, z]}>
              <boxGeometry args={[0.05, 0.8, 0.8]} />
              <meshStandardMaterial color="#111" />
              <Edges color="#333" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
});

function CoolingFan({ position }: { position: [number, number, number] }) {
  const blades = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (blades.current) blades.current.rotation.y += delta * 10;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[2.2, 2.2, 1, 32]} />
        <meshStandardMaterial color="#111" metalness={0.6} roughness={0.5} />
        <Edges color={BORDER} threshold={30} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[2, 2, 1.1, 32]} />
        <meshStandardMaterial color="#000" />
      </mesh>
      <group ref={blades} position={[0, 0.5, 0]}>
        <mesh>
          <cylinderGeometry args={[0.5, 0.5, 0.8, 16]} />
          <meshStandardMaterial color="#333" />
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <mesh key={i} rotation={[0, i * ((Math.PI * 2) / 7), 0]}>
            <boxGeometry args={[0.1, 0.8, 1.8]} />
            <meshStandardMaterial color="#888" metalness={0.8} roughness={0.2} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 1.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.6, 2.2, 32]} />
        <meshStandardMaterial color="#111" side={THREE.DoubleSide} transparent opacity={0.8} />
        <Edges color="#555" />
      </mesh>
    </group>
  );
}

const Heatsink = memo(function Heatsink() {
  return (
    <group>
      <mesh position={[0, 0.5, -8]} castShadow>
        <boxGeometry args={[10, 1, 3]} />
        <meshStandardMaterial color="#111" metalness={0.8} roughness={0.4} />
        <Edges color={BORDER} />
      </mesh>
      {Array.from({ length: 20 }).map((_, i) => (
        <mesh key={i} position={[-4.5 + i * 0.5, 1.2, -8]}>
          <boxGeometry args={[0.1, 0.8, 2.8]} />
          <meshStandardMaterial color="#050505" />
        </mesh>
      ))}
    </group>
  );
});

/* -------------------------------------------------------------------------- */
/* Modules                                                                    */
/* -------------------------------------------------------------------------- */

const ONE = new THREE.Vector3(1, 1, 1);
const HOVER_SCALE = new THREE.Vector3(1.05, 1.05, 1.05);

function ChipModule({
  module,
  onNavigate,
  isHovered,
  setHovered,
  isCentral,
  labelScale,
}: {
  module: BoardModule;
  onNavigate: (s: string) => void;
  isHovered: boolean;
  setHovered: (id: string | null) => void;
  isCentral: boolean;
  labelScale: number;
}) {
  const group = useRef<THREE.Group>(null);
  const led = useRef<THREE.MeshBasicMaterial>(null);
  useCursor(isHovered);

  useFrame((state, delta) => {
    if (group.current) group.current.scale.lerp(isHovered ? HOVER_SCALE : ONE, Math.min(1, delta * 5));
    // Corner LED breathes while hovered
    if (led.current) {
      const k = isHovered ? 0.6 + 0.4 * Math.sin(state.clock.elapsedTime * 8) : 1;
      led.current.color.setRGB(0.85 * k + 0.15, 0.1 * k, 0.1 * k);
    }
  });

  const baseSize = isCentral ? 3 : 2;
  const pos = useMemo(() => mapPosTo3D(module.position.x, module.position.y), [module.position.x, module.position.y]);

  return (
    <group position={pos}>
      <mesh position={[0, 0.15, 0]} receiveShadow castShadow>
        <boxGeometry args={[baseSize + 0.4, 0.3, baseSize + 0.4]} />
        <meshStandardMaterial color="#1a1a1a" metalness={0.5} roughness={0.7} />
        <Edges color="#555" />
      </mesh>

      <group
        ref={group}
        position={[0, 0.5, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onNavigate(module.screen);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(module.id);
        }}
        onPointerOut={() => setHovered(null)}
      >
        <mesh castShadow receiveShadow>
          <boxGeometry args={[baseSize, 0.6, baseSize]} />
          <meshStandardMaterial color="#111111" roughness={0.1} metalness={0.8} envMapIntensity={2} />
          <Edges color={isHovered ? RED : BORDER} threshold={15} />
        </mesh>
        <mesh position={[baseSize / 2 - 0.2, 0.31, baseSize / 2 - 0.2]}>
          <boxGeometry args={[0.4, 0.02, 0.4]} />
          <meshBasicMaterial ref={led} color={RED} toneMapped={false} />
        </mesh>

        <Html position={[0, 2, 0]} center distanceFactor={20 * labelScale} transform sprite zIndexRange={[20, 0]}>
          <button
            type="button"
            tabIndex={-1}
            onClick={() => onNavigate(module.screen)}
            onPointerEnter={() => setHovered(module.id)}
            onPointerLeave={() => setHovered(null)}
            className={`block cursor-pointer whitespace-nowrap border-l-2 bg-black/90 px-2 py-1 font-mono text-[10px] font-bold tracking-widest transition-colors ${
              isHovered ? "border-red-600 text-red-500" : "border-gray-600 text-gray-400"
            }`}
          >
            {module.label.toUpperCase()}
          </button>
        </Html>
      </group>
    </group>
  );
}

/** One persistent light that glides to the hovered chip (no shader recompiles). */
function HoverLight({ target }: { target: THREE.Vector3 | null }) {
  const light = useRef<THREE.PointLight>(null);
  useFrame((_, delta) => {
    const l = light.current;
    if (!l) return;
    const k = Math.min(1, delta * 8);
    if (target) l.position.lerp(target, k);
    l.intensity += ((target ? 9 : 0) - l.intensity) * k;
  });
  return <pointLight ref={light} position={[0, 2.5, 0]} intensity={0} distance={9} decay={2} color={RED} />;
}

/* -------------------------------------------------------------------------- */
/* Camera: the original framing, pulled back only when the board won't fit   */
/* -------------------------------------------------------------------------- */

const CAMERA_DIR = new THREE.Vector3(0, 35, 30).normalize();
const CAMERA_BASE = Math.hypot(35, 30);

function CameraFit({
  onDistance,
  view,
}: {
  onDistance: (d: number) => void;
  view?: readonly [number, number, number];
}) {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  // Re-fit once OrbitControls registers itself as the default controls
  const controlsReady = useThree((s) => Boolean(s.controls));
  useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const vfov = THREE.MathUtils.degToRad(cam.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    // Fit the spread of modules and their labels (about 85% of the board), not
    // the bare board edges, so phones keep the map as large as it can be
    const fitW = (BOARD_WIDTH * 0.86) / 2 / Math.tan(hfov / 2);
    const dist = Math.max(CAMERA_BASE, fitW);
    // Raise the orbit limit first, or OrbitControls clamps the camera straight back in
    const controls = get().controls as unknown as { maxDistance: number } | null;
    if (controls) controls.maxDistance = Math.max(50, dist * 1.15);
    if (view) cam.position.set(...view).setLength(dist);
    else cam.position.copy(CAMERA_DIR).multiplyScalar(dist);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    onDistance(dist);
    get().invalidate();
    // On demand (reduced motion, paused) one frame can land before the labels
    // mount, leaving them in the corner; a second frame puts them in place
    const settle = window.setTimeout(() => get().invalidate(), 300);
    return () => window.clearTimeout(settle);
  }, [get, size.width, size.height, onDistance, controlsReady, view]);
  return null;
}

/* -------------------------------------------------------------------------- */
/* Scene                                                                      */
/* -------------------------------------------------------------------------- */

export default function MotherboardScene({
  modules,
  onNavigate,
  hoveredModule,
  setHoveredModule,
  compact = false,
  paused = false,
  view,
}: MotherboardSceneProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [dpr, setDpr] = useState(1.5);
  const [camDistance, setCamDistance] = useState(CAMERA_BASE);
  const onDistance = useCallback((d: number) => setCamDistance(d), []);
  const maxDistance = Math.max(50, camDistance * 1.15);
  // When the camera pulls back to fit a narrow screen, push the fog back by the
  // same amount so the board keeps exactly the desktop look instead of fading out.
  const fogShift = camDistance - CAMERA_BASE;
  // Labels shrink with distance; give back part of that on narrow screens so they stay readable
  const labelScale = Math.sqrt(camDistance / CAMERA_BASE);

  // Render nothing while off screen or in a background tab
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    const onVis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = () => setReduced(mq.matches);
    onMq();
    mq.addEventListener("change", onMq);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      mq.removeEventListener("change", onMq);
    };
  }, []);

  const moving = !reduced && !paused;
  const frameloop = !onScreen || !tabVisible ? "never" : moving ? "always" : "demand";

  const centralIsPresent = modules.some((m) => m.id === CENTRAL);
  const connections = useMemo(() => {
    const central = modules.find((m) => m.id === CENTRAL);
    if (!central) return [];
    const c = mapPosTo3D(central.position.x, central.position.y);
    return modules
      .filter((m) => m.id !== CENTRAL)
      .map((m, i) => ({
        id: m.id,
        start: c,
        end: mapPosTo3D(m.position.x, m.position.y),
        active: m.status !== "idle",
        offset: (i * 0.137) % 1,
      }));
  }, [modules]);

  const hoverTarget = useMemo(() => {
    const m = modules.find((x) => x.id === hoveredModule);
    if (!m) return null;
    const v = mapPosTo3D(m.position.x, m.position.y);
    v.y = 2.5;
    return v;
  }, [modules, hoveredModule]);

  const aberration = useMemo(() => new THREE.Vector2(0.002, 0.002), []);

  return (
    <div
      ref={wrap}
      className="relative h-full w-full overflow-hidden bg-black"
      style={{ touchAction: compact ? "pan-y" : "none" }}
    >
      <Canvas
        shadows
        frameloop={frameloop}
        dpr={[1, dpr]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ position: [0, 35, 30], fov: 30, near: 1, far: 200 }}
        onPointerMissed={() => setHoveredModule(null)}
      >
        {/* Only the pixel ratio adapts on weak GPUs; every effect stays on */}
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(1.5)} />
        <CameraFit onDistance={onDistance} view={view} />

        <color attach="background" args={["#050505"]} />
        <fog attach="fog" args={["#050505", 25 + fogShift, 80 + fogShift]} />

        <ambientLight intensity={5} />
        <directionalLight position={[10, 20, 5]} intensity={0.6} color="#ffffff" castShadow shadow-bias={-0.0001} />
        <pointLight position={[-20, 10, -20]} intensity={2} color={RED} distance={50} />
        <pointLight position={[20, 15, 20]} intensity={1} color="#e0f2fe" distance={50} />
        <HoverLight target={hoverTarget} />

        <Sparkles count={50} scale={30} size={2} speed={moving ? 0.2 : 0} opacity={0.3} color="#ffffff" />

        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]} receiveShadow>
            <planeGeometry args={[100, 100]} />
            <MeshReflectorMaterial
              blur={[400, 100]}
              resolution={compact ? 512 : 1024}
              mixBlur={1}
              mixStrength={60}
              roughness={0.15}
              depthScale={1}
              minDepthThreshold={0.5}
              maxDepthThreshold={1.2}
              color="#080808"
              metalness={0.9}
              mirror={0}
            />
            <Edges color="#333" threshold={1} />
          </mesh>

          <InstancedCapacitors />
          <InstancedResistors />
          <InstancedChips />

          <RAMBank position={[12, 0, 0]} />
          <CoolingFan position={[-12, 0, -8]} />
          <CoolingFan position={[-12, 0, 8]} />
          <Heatsink />

          {connections.map((c) => (
            <WireBundle
              key={c.id}
              start={c.start}
              end={c.end}
              active={c.active}
              hot={hoveredModule === c.id}
              offset={c.offset}
            />
          ))}

          {modules.map((m) => (
            <ChipModule
              key={m.id}
              module={m}
              onNavigate={onNavigate}
              isHovered={hoveredModule === m.id}
              setHovered={setHoveredModule}
              isCentral={m.id === CENTRAL}
              labelScale={labelScale}
            />
          ))}

          {centralIsPresent && (
            <group>
              <mesh position={[0, 0.1, 0]} receiveShadow>
                <cylinderGeometry args={[4, 4.2, 0.2, 8]} />
                <meshStandardMaterial color="#333" />
                <Edges color={BORDER} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.22, 0]}>
                <ringGeometry args={[3.8, 3.9, 32]} />
                <meshBasicMaterial color={RED} toneMapped={false} />
              </mesh>
            </group>
          )}
        </group>

        <BakeShadows />
        <OrbitControls
          makeDefault
          enableZoom={!compact}
          enableRotate={!compact}
          enablePan={false}
          maxDistance={maxDistance}
          minDistance={10}
          maxPolarAngle={Math.PI / 2.5}
          minPolarAngle={Math.PI / 6}
          autoRotate={moving}
          autoRotateSpeed={0.2}
        />

        <EffectComposer enableNormalPass={false}>
          <Bloom luminanceThreshold={0.5} mipmapBlur intensity={1.5} radius={0.5} />
          <ChromaticAberration offset={aberration} radialModulation={false} modulationOffset={0} />
          <Vignette eskil={false} offset={0.1} darkness={0.9} />
        </EffectComposer>
      </Canvas>

      {/* Minimal HUD, as in the original */}
      <div className="pointer-events-none absolute bottom-4 right-4 z-10 text-right">
        <div className={`font-mono text-xs font-bold tracking-widest text-red-600 ${moving ? "animate-pulse" : ""}`}>
          ● LIVE_FEED
        </div>
        <div className="mt-1 font-mono text-[10px] text-white/40">
          NEXUS_CORE // V.2.1.0
          <br />
          MODULES_ONLINE: {modules.filter((m) => m.status !== "idle").length}/{modules.length}
        </div>
      </div>
    </div>
  );
}
