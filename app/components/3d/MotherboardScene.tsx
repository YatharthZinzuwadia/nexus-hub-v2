"use client";

/**
 * SYSTEM MAP — a 3D motherboard where every chip is a screen of the app.
 *
 * Performance budget (what changed from v1 and why):
 *  - No MeshReflectorMaterial: it re-rendered the whole scene into a 1024px
 *    blurred mirror every frame. The board is now a shader grid (drei <Grid>).
 *  - No shadows, no per-packet point lights (7 dynamic lights recompiled every
 *    material). Packets are emissive and the bloom pass makes them glow.
 *  - No chromatic aberration pass; bloom + vignette only, and only on
 *    capable devices (PerformanceMonitor drops them and the DPR on decline).
 *  - Every repeated part is instanced; random layouts are seeded so they don't
 *    reshuffle on re-render; nothing allocates inside useFrame.
 *  - The render loop stops when the canvas is off screen or the tab is hidden,
 *    and goes on-demand under reduced motion.
 *  - The camera fits the board to any aspect ratio (phone portrait to 32:9).
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Edges,
  Grid,
  Html,
  Instance,
  Instances,
  OrbitControls,
  PerformanceMonitor,
  useCursor,
} from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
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
  /** Lighter scene for phones: fewer parts, no post-processing, no orbit */
  compact?: boolean;
  /** User paused the idle motion (loops longer than 5s need a pause) */
  paused?: boolean;
}

const BOARD_W = 40;
const BOARD_H = 28;
const CENTRAL_ID = "copilot";

const RED = new THREE.Color("#ff3b30");
const RED_DIM = "#b0201a";
const INK = "#f4ecea";
const METAL = "#141212";

const to3D = (x: number, y: number, h = 0.6) =>
  new THREE.Vector3((x / 100) * BOARD_W - BOARD_W / 2, h, (y / 100) * BOARD_H - BOARD_H / 2);

/** Deterministic PRNG (mulberry32) so the board looks the same every render */
function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Places that random parts must avoid (chips, socket, fans, RAM) */
const KEEP_OUT: [number, number, number][] = [
  [0, 0, 5.2],
  [-11, -7, 2.4],
  [11, -7, 2.4],
  [-11, 7, 2.4],
  [11, 7, 2.4],
  [0, -10.5, 2.4],
  [0, 10.5, 2.4],
  [-16.5, -8.5, 3],
  [-16.5, 8.5, 3],
  [-16.5, 0, 2.6],
  [16.5, 0, 4],
];
const isFree = (x: number, z: number, pad = 0) => KEEP_OUT.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r + pad);

/* -------------------------------------------------------------------------- */
/* Wires & packets                                                            */
/* -------------------------------------------------------------------------- */

const wirePath = (start: THREE.Vector3, end: THREE.Vector3) => {
  const rise = 2.4;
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

function Packet({ curve, offset, speed, animate }: { curve: THREE.CatmullRomCurve3; offset: number; speed: number; animate: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  // Scratch objects reused every frame — no garbage in the render loop
  const p = useMemo(() => new THREE.Vector3(), []);
  const tan = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);

  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = animate ? (clock.elapsedTime * speed * 0.18 + offset) % 1 : offset;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tan);
    m.position.copy(p);
    m.quaternion.copy(q.setFromUnitVectors(UP, tan.normalize()));
  });

  return (
    <mesh ref={ref}>
      <boxGeometry args={[0.12, 0.5, 0.12]} />
      <meshBasicMaterial color={RED} toneMapped={false} />
    </mesh>
  );
}

function Wire({ start, end, active, highlighted, animate }: { start: THREE.Vector3; end: THREE.Vector3; active: boolean; highlighted: boolean; animate: boolean }) {
  const curve = useMemo(() => wirePath(start, end), [start, end]);
  const sheath = useMemo(() => new THREE.TubeGeometry(curve, 48, 0.085, 6, false), [curve]);
  const core = useMemo(() => new THREE.TubeGeometry(curve, 48, 0.035, 5, false), [curve]);
  useEffect(() => () => (sheath.dispose(), core.dispose()), [sheath, core]);

  return (
    <group>
      <mesh geometry={sheath}>
        <meshStandardMaterial color="#2b2726" roughness={0.45} metalness={0.6} />
      </mesh>
      <mesh geometry={core}>
        <meshBasicMaterial
          color={highlighted ? RED : active ? INK : "#3a3434"}
          transparent
          opacity={highlighted ? 1 : active ? 0.55 : 0.35}
          toneMapped={!highlighted}
        />
      </mesh>
      {active && (
        <>
          <Packet curve={curve} offset={0.1} speed={1} animate={animate} />
          <Packet curve={curve} offset={0.6} speed={1} animate={animate} />
        </>
      )}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Instanced hardware                                                         */
/* -------------------------------------------------------------------------- */

function Components({ compact }: { compact: boolean }) {
  const { caps, resistors, chips } = useMemo(() => {
    const rnd = seeded(7);
    const caps: [number, number, number][] = [];
    const resistors: [number, number, number][] = [];
    const chips: [number, number, number][] = [];

    // Capacitor banks beside the socket (VRM look), then a scatter
    for (let i = 0; i < 24; i++) {
      caps.push([-5.6 - (i % 3) * 0.55, 0.2, -3.3 + Math.floor(i / 3) * 0.95]);
      caps.push([5.6 + (i % 3) * 0.55, 0.2, -3.3 + Math.floor(i / 3) * 0.95]);
    }
    while (caps.length < (compact ? 64 : 90)) {
      const x = (rnd() - 0.5) * 36;
      const z = (rnd() - 0.5) * 24;
      if (isFree(x, z, 0.4)) caps.push([x, 0.2, z]);
    }
    while (resistors.length < (compact ? 90 : 220)) {
      const x = (rnd() - 0.5) * 37;
      const z = (rnd() - 0.5) * 25;
      if (isFree(x, z)) resistors.push([x, 0.05, z]);
    }
    while (chips.length < (compact ? 14 : 26)) {
      const x = (rnd() - 0.5) * 34;
      const z = (rnd() - 0.5) * 23;
      if (isFree(x, z, 1)) chips.push([x, 0.1, z]);
    }
    return { caps, resistors, chips };
  }, [compact]);

  const rnd = useMemo(() => seeded(11), []);
  const rot = useMemo(() => resistors.map(() => (rnd() > 0.5 ? 0 : Math.PI / 2)), [resistors, rnd]);
  const chipScale = useMemo(() => chips.map(() => 0.55 + rnd() * 0.8), [chips, rnd]);

  return (
    <>
      <Instances limit={caps.length}>
        <cylinderGeometry args={[0.16, 0.16, 0.42, 10]} />
        <meshStandardMaterial color="#3b3634" metalness={0.85} roughness={0.25} />
        {caps.map((p, i) => (
          <Instance key={i} position={p} />
        ))}
      </Instances>
      <Instances limit={resistors.length}>
        <boxGeometry args={[0.22, 0.09, 0.1]} />
        <meshStandardMaterial color="#1d1a19" metalness={0.4} roughness={0.6} />
        {resistors.map((p, i) => (
          <Instance key={i} position={p} rotation={[0, rot[i], 0]} />
        ))}
      </Instances>
      <Instances limit={chips.length}>
        <boxGeometry args={[1, 0.18, 1]} />
        <meshStandardMaterial color="#0d0b0b" metalness={0.5} roughness={0.35} />
        {chips.map((p, i) => (
          <Instance key={i} position={p} scale={[chipScale[i], 1, chipScale[i]]} />
        ))}
      </Instances>
    </>
  );
}

function RamBank() {
  const sticks = [-1.35, -0.45, 0.45, 1.35];
  return (
    <group position={[16.5, 0, 0]}>
      <Instances limit={4}>
        <boxGeometry args={[0.22, 1.5, 6.4]} />
        <meshStandardMaterial color="#1e1b1a" metalness={0.7} roughness={0.3} />
        {sticks.map((x) => (
          <Instance key={x} position={[x, 0.75, 0]} />
        ))}
      </Instances>
      {/* Red heat-spreader strip on each stick */}
      <Instances limit={4}>
        <boxGeometry args={[0.24, 0.06, 6.4]} />
        <meshBasicMaterial color={RED_DIM} />
        {sticks.map((x) => (
          <Instance key={x} position={[x, 1.53, 0]} />
        ))}
      </Instances>
      {/* Memory ICs, 5 per stick, one instanced draw */}
      <Instances limit={20}>
        <boxGeometry args={[0.04, 0.7, 0.85]} />
        <meshStandardMaterial color="#0b0a0a" />
        {sticks.flatMap((x) => [-2.4, -1.2, 0, 1.2, 2.4].map((z) => <Instance key={`${x}${z}`} position={[x + 0.13, 0.75, z]} />))}
      </Instances>
    </group>
  );
}

function Fan({ position, animate }: { position: [number, number, number]; animate: boolean }) {
  const blades = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (animate && blades.current) blades.current.rotation.y += delta * 6;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[2.2, 2.2, 1, 40, 1, true]} />
        <meshStandardMaterial color={METAL} metalness={0.6} roughness={0.45} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.2, 40]} />
        <meshStandardMaterial color="#050404" />
      </mesh>
      <group ref={blades} position={[0, 0.55, 0]}>
        <mesh>
          <cylinderGeometry args={[0.55, 0.55, 0.7, 20]} />
          <meshStandardMaterial color="#2a2524" metalness={0.5} roughness={0.4} />
        </mesh>
        <Instances limit={7}>
          <boxGeometry args={[0.08, 0.55, 1.65]} />
          <meshStandardMaterial color="#6f6866" metalness={0.8} roughness={0.25} />
          {Array.from({ length: 7 }, (_, i) => {
            const a = (i / 7) * Math.PI * 2;
            return <Instance key={i} position={[Math.sin(a) * 1.15, 0, Math.cos(a) * 1.15]} rotation={[0.35, a, 0]} />;
          })}
        </Instances>
      </group>
      <mesh position={[0, 1.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.05, 2.2, 40]} />
        <meshBasicMaterial color={RED_DIM} />
      </mesh>
    </group>
  );
}

function Heatsink() {
  return (
    <group position={[-16.5, 0, 0]}>
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[2.6, 0.5, 4.6]} />
        <meshStandardMaterial color="#1a1716" metalness={0.8} roughness={0.35} />
      </mesh>
      <Instances limit={12}>
        <boxGeometry args={[2.5, 0.9, 0.08]} />
        <meshStandardMaterial color="#2c2726" metalness={0.9} roughness={0.3} />
        {Array.from({ length: 12 }, (_, i) => (
          <Instance key={i} position={[0, 0.95, -2.1 + i * 0.38]} />
        ))}
      </Instances>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Interactive chips                                                          */
/* -------------------------------------------------------------------------- */

function Chip({
  module,
  central,
  hovered,
  onHover,
  onNavigate,
}: {
  module: BoardModule;
  central: boolean;
  hovered: boolean;
  onHover: (id: string | null) => void;
  onNavigate: (screen: string) => void;
}) {
  const lift = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  useCursor(hovered);
  // In on-demand mode (paused / reduced motion) request frames until settled
  useEffect(() => invalidate(), [hovered, invalidate]);
  const size = central ? 3.2 : 2.1;
  const pos = useMemo(() => to3D(module.position.x, module.position.y, 0), [module.position.x, module.position.y]);

  // Ease toward the hover state; stop touching the transform once settled
  useFrame((_, delta) => {
    const g = lift.current;
    if (!g) return;
    const target = hovered ? 0.35 : 0;
    const d = target - g.position.y;
    if (Math.abs(d) > 0.001) {
      g.position.y += d * Math.min(1, delta * 12);
      invalidate();
    }
  });

  return (
    <group position={pos}>
      {/* Socket plate */}
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[size + 0.5, 0.24, size + 0.5]} />
        <meshStandardMaterial color="#191615" metalness={0.5} roughness={0.7} />
      </mesh>

      <group
        ref={lift}
        onClick={(e) => {
          e.stopPropagation();
          onNavigate(module.screen);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(module.id);
        }}
        onPointerOut={() => onHover(null)}
      >
        <mesh position={[0, 0.55, 0]}>
          <boxGeometry args={[size, 0.55, size]} />
          <meshStandardMaterial color="#0f0d0d" roughness={0.18} metalness={0.85} />
          <Edges color={hovered ? "#ff5a4f" : central ? "#c4302a" : "#5a2a27"} threshold={15} />
        </mesh>
        {/* Status LED in the corner */}
        <mesh position={[size / 2 - 0.28, 0.84, size / 2 - 0.28]}>
          <boxGeometry args={[0.32, 0.03, 0.32]} />
          <meshBasicMaterial
            color={module.status === "processing" ? RED : module.status === "online" ? "#4ade80" : "#57534e"}
            toneMapped={false}
          />
        </mesh>
        {central && (
          <mesh position={[0, 0.84, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.7, 0.82, 48]} />
            <meshBasicMaterial color={RED} toneMapped={false} />
          </mesh>
        )}

        <Html position={[0, 1.9, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
          <div
            className={`whitespace-nowrap border-l-2 px-2 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] transition-colors ${
              hovered ? "border-[#ff3b30] bg-black/90 text-[#ff6a60]" : "border-white/25 bg-black/70 text-white/70"
            }`}
          >
            {module.label.toUpperCase()}
          </div>
        </Html>
      </group>
    </group>
  );
}

/** Slow idle sway of the whole board; holds still while something is hovered */
function Sway({ active, children }: { active: boolean; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const t = useRef(0);
  useFrame((_, delta) => {
    if (!g.current) return;
    if (active) t.current += delta;
    g.current.rotation.y = Math.sin(t.current * 0.18) * 0.22;
  });
  return <group ref={g}>{children}</group>;
}

/* -------------------------------------------------------------------------- */
/* Camera: fit the whole board to any aspect ratio                            */
/* -------------------------------------------------------------------------- */

const VIEW_DIR = new THREE.Vector3(0, 33, 27).normalize();

function CameraRig({ compact }: { compact: boolean }) {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  useEffect(() => {
    // Read the camera through get() so we mutate the three.js object, not hook state.
    const cam = get().camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const vfov = THREE.MathUtils.degToRad(cam.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    // Distance so the board (+ margin) fits both horizontally and vertically
    const fitW = (BOARD_W + 4) / 2 / Math.tan(hfov / 2);
    const fitH = (BOARD_H * 0.9 + 4) / 2 / Math.tan(vfov / 2);
    const dist = Math.max(fitW, fitH) * (compact ? 0.92 : 1);
    cam.position.copy(VIEW_DIR).multiplyScalar(dist);
    cam.near = 1;
    cam.far = dist * 3;
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    get().invalidate();
  }, [get, size.width, size.height, compact]);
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
}: MotherboardSceneProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [quality, setQuality] = useState<"high" | "low">(compact ? "low" : "high");
  const [dpr, setDpr] = useState(compact ? 1.25 : 1.75);

  // Pause rendering when off screen / tab hidden; honour reduced motion
  useEffect(() => {
    const el = wrap.current;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: "80px" });
    if (el) io.observe(el);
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

  const animate = !reduced && !paused;
  const frameloop = !onScreen || !tabVisible ? "never" : animate ? "always" : "demand";

  const central = modules.find((m) => m.id === CENTRAL_ID);
  const wires = useMemo(() => {
    if (!central) return [];
    const start = to3D(central.position.x, central.position.y);
    return modules
      .filter((m) => m.id !== CENTRAL_ID)
      .map((m) => ({ id: m.id, start, end: to3D(m.position.x, m.position.y), active: m.status !== "idle" }));
  }, [modules, central]);

  return (
    <div
      ref={wrap}
      className="relative h-full w-full overflow-hidden bg-[#0b0909]"
      // Let the page scroll on touch: the canvas never captures vertical pans
      style={{ touchAction: compact ? "pan-y" : "none" }}
    >
      <Canvas
        dpr={[1, dpr]}
        frameloop={frameloop}
        gl={{ antialias: quality === "high", powerPreference: "high-performance", alpha: false, stencil: false }}
        camera={{ fov: 30, position: [0, 33, 27] }}
        onPointerMissed={() => setHoveredModule(null)}
      >
        <PerformanceMonitor
          onDecline={() => {
            setQuality("low");
            setDpr(1);
          }}
        />
        <CameraRig compact={compact} />
        <color attach="background" args={["#0b0909"]} />
        <fog attach="fog" args={["#0b0909", 40, 110]} />

        <ambientLight intensity={1.4} />
        <directionalLight position={[10, 24, 8]} intensity={1.6} />
        <directionalLight position={[-18, 10, -14]} intensity={1.2} color="#ff6b5e" />
        <hemisphereLight args={["#fff4f2", "#160c0b", 0.5]} />

        <Sway active={animate && !paused && !hoveredModule}>
        {/* PCB: solder mask + trace grid as one cheap shader plane */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
          <planeGeometry args={[BOARD_W + 2, BOARD_H + 2]} />
          <meshStandardMaterial color="#120f0f" roughness={0.55} metalness={0.4} />
        </mesh>
        <Grid
          position={[0, 0, 0]}
          args={[BOARD_W + 2, BOARD_H + 2]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor="#2a1514"
          sectionSize={4}
          sectionThickness={0.9}
          sectionColor="#5c1b17"
          fadeDistance={120}
          infiniteGrid={false}
        />

        <Components compact={compact} />
        <RamBank />
        <Heatsink />
        <Fan position={[-16.5, 0, -8.5]} animate={animate} />
        <Fan position={[-16.5, 0, 8.5]} animate={animate} />

        {/* CPU socket ring around the central module */}
        {central && (
          <group>
            <mesh position={[0, 0.05, 0]}>
              <cylinderGeometry args={[4.2, 4.4, 0.1, 8]} />
              <meshStandardMaterial color="#1f1b1a" metalness={0.6} roughness={0.5} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.12, 0]}>
              <ringGeometry args={[3.9, 4.02, 8]} />
              <meshBasicMaterial color={RED} toneMapped={false} />
            </mesh>
          </group>
        )}

        {wires.map((w) => (
          <Wire
            key={w.id}
            start={w.start}
            end={w.end}
            active={w.active}
            highlighted={hoveredModule === w.id}
            animate={animate}
          />
        ))}

        {modules.map((m) => (
          <Chip
            key={m.id}
            module={m}
            central={m.id === CENTRAL_ID}
            hovered={hoveredModule === m.id}
            onHover={setHoveredModule}
            onNavigate={onNavigate}
          />
        ))}

        </Sway>

        <OrbitControls
          makeDefault
          enablePan={false}
          enableZoom={false}
          enableRotate={!compact}
          enableDamping
          dampingFactor={0.08}
          minPolarAngle={Math.PI / 7}
          maxPolarAngle={Math.PI / 2.6}
          minAzimuthAngle={-Math.PI / 5}
          maxAzimuthAngle={Math.PI / 5}
        />

        {quality === "high" && (
          <EffectComposer multisampling={0}>
            <Bloom mipmapBlur luminanceThreshold={0.9} intensity={0.9} radius={0.6} />
            <Vignette offset={0.25} darkness={0.75} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}
