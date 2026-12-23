"use client";

/**
 * SYSTEM MAP: the original NexusHub motherboard. Reflective board, baked
 * shadows, dust, glowing data packets with their own lights, bloom, chromatic
 * aberration and vignette, and the camera's slow drift.
 *
 * It is the stage of the dashboard, so it also:
 * - takes the colour of the solder mask (black, red or white)
 * - leaves room for what the page lays over it (`inset`), without cropping
 * - shows each module's name etched on its chip and its live number on a label
 * - dives into the chip you pick before the page changes
 *
 * How it stays cheap:
 * - Renders nothing while off screen or in a hidden tab, and only on demand
 *   under reduced motion or when paused.
 * - No allocations inside useFrame (vectors and quaternions are reused).
 * - Seeded layout, so the board is identical on every visit.
 * - Phones: a lighter reflector and no drag-rotate, so page scroll is never
 *   trapped by the canvas.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  BakeShadows,
  Edges,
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
import { routeBoard, WORLD } from "@/lib/board/route";
import { useThemeStore, type Mask } from "@/lib/store/theme-store";
import glyphs from "@/lib/type/trace-glyphs.json";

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
  /** Live number under the name, e.g. "8 open" */
  value?: string;
  /** Turn the number to the signal colour */
  alert?: boolean;
}

/** Pixels on each side of the canvas that the page covers with other things. */
export interface SceneInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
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
  inset?: SceneInset;
  /** Called when a chip is picked, as the camera starts to dive */
  onDive?: () => void;
}

const NO_INSET: SceneInset = { top: 0, right: 0, bottom: 0, left: 0 };
const DIVE_MS = 620;

/** What changes with the solder mask. Parts, cables and lights stay the same. */
const MASK_LOOK: Record<
  Mask,
  { page: string; ground: string; copper: string; copperOpacity: number; mirror: number; metal: number; bloom: number; vignette: number; ambient: number; etch: string; fog: [near: number, far: number] }
> = {
  dark: { page: "#070505", ground: "#080808", copper: "#5e3f22", copperOpacity: 0.5, mirror: 60, metal: 0.9, bloom: 0.5, vignette: 0.9, ambient: 5, etch: "#b9b2a8", fog: [25, 80] },
  red: { page: "#1c0405", ground: "#3d0608", copper: "#7d1a14", copperOpacity: 0.85, mirror: 26, metal: 0.9, bloom: 0.62, vignette: 0.82, ambient: 5, etch: "#cfc4b8", fog: [25, 80] },
  // The ground is darker than it looks here: ambient light lifts it to near white,
  // and a paler one would pass the bloom threshold and wash out the parts
  light: { page: "#e9e7e2", ground: "#b1aea7", copper: "#8a6424", copperOpacity: 0.7, mirror: 0.8, metal: 0.2, bloom: 1.8, vignette: 0.08, ambient: 4.6, etch: "#cfc9be", fog: [36, 110] },
};

const GOLD = "#d9b45f";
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
/* Copper: traces under the mask, leads on the chips, names etched on top     */
/* -------------------------------------------------------------------------- */

const FIELD_SIZE = 64; // world units the copper pattern covers

/** The same routed board the rest of the site is drawn on, as an alpha map. */
const CopperField = memo(function CopperField({ look, compact }: { look: (typeof MASK_LOOK)[Mask]; compact: boolean }) {
  const texture = useMemo(() => {
    const px = compact ? 1024 : 2048;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d")!;
    const span = 1900; // pixels of the drawn board shown across the field
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, px, px);
    ctx.scale(px / span, px / span);
    ctx.translate(span / 2 - WORLD.width / 2, span / 2 - WORLD.height / 2);
    ctx.strokeStyle = ctx.fillStyle = "#fff";
    ctx.lineWidth = 3.6;
    ctx.lineCap = ctx.lineJoin = "round";
    const { bundles, parts } = routeBoard();
    for (const b of bundles) {
      ctx.beginPath();
      for (const line of b.lines) {
        ctx.moveTo(line[0], line[1]);
        for (let i = 2; i < line.length; i += 2) ctx.lineTo(line[i], line[i + 1]);
      }
      ctx.stroke();
      for (const [x, y] of b.vias) {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const part of parts) for (const pad of part.pads) ctx.fillRect(...pad);
    const map = new THREE.CanvasTexture(canvas);
    map.anisotropy = 8;
    return map;
  }, [compact]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.085, 0]}>
      <planeGeometry args={[FIELD_SIZE, FIELD_SIZE]} />
      <meshStandardMaterial
        color={look.copper}
        alphaMap={texture}
        transparent
        opacity={look.copperOpacity}
        metalness={0.55}
        roughness={0.35}
        depthWrite={false}
      />
    </mesh>
  );
});

/** Gull-wing leads around every module, the way a real QFP chip is soldered. */
const ChipLeads = memo(function ChipLeads({ modules }: { modules: BoardModule[] }) {
  const leads = useMemo(() => {
    const items: { pos: [number, number, number]; turned: boolean }[] = [];
    for (const m of modules) {
      const size = (m.id === CENTRAL ? 3 : 2) + 0.4;
      const count = m.id === CENTRAL ? 12 : 8;
      const c = mapPosTo3D(m.position.x, m.position.y);
      for (let i = 0; i < count; i++) {
        const along = ((i + 0.5) / count - 0.5) * (size - 0.25);
        const out = size / 2 + 0.17;
        items.push(
          { pos: [c.x + along, 0.62, c.z + out], turned: false },
          { pos: [c.x + along, 0.62, c.z - out], turned: false },
          { pos: [c.x + out, 0.62, c.z + along], turned: true },
          { pos: [c.x - out, 0.62, c.z + along], turned: true },
        );
      }
    }
    return items;
  }, [modules]);
  return (
    <Instances range={leads.length} limit={600}>
      <boxGeometry args={[0.13, 0.07, 0.42]} />
      <meshStandardMaterial color={GOLD} metalness={0.75} roughness={0.28} />
      {leads.map((l, i) => (
        <Instance key={i} position={l.pos} rotation={[0, l.turned ? Math.PI / 2 : 0, 0]} />
      ))}
    </Instances>
  );
});

/** A module's name laser-etched on its chip, in the site's own letters. */
function useEtching(text: string) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    const font = glyphs as unknown as Record<string, [number, ...[number, number][][]]>;
    const words = text.toUpperCase().split(" ");
    const widths = words.map((w) => Array.from(w).reduce((sum, c) => sum + (font[c]?.[0] ?? 0) + 170, -170));
    const scale = Math.min(0.19, 400 / Math.max(...widths));
    ctx.strokeStyle = "#fff";
    ctx.lineCap = ctx.lineJoin = "round";
    words.forEach((word, row) => {
      let x = 56;
      const baseline = 74 + 700 * scale + row * 960 * scale;
      for (const char of word) {
        const [width, ...lines] = font[char] ?? [0];
        ctx.lineWidth = 84 * scale;
        ctx.beginPath();
        for (const line of lines)
          line.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * scale, baseline - py * scale) : ctx.moveTo(x + px * scale, baseline - py * scale)));
        ctx.stroke();
        x += (width + 170) * scale;
      }
    });
    // Pin 1 marker
    ctx.beginPath();
    ctx.arc(74, 440, 15, 0, Math.PI * 2);
    ctx.lineWidth = 7;
    ctx.stroke();
    const map = new THREE.CanvasTexture(canvas);
    map.anisotropy = 8;
    return map;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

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
  etch,
}: {
  module: BoardModule;
  onNavigate: (s: string) => void;
  isHovered: boolean;
  setHovered: (id: string | null) => void;
  isCentral: boolean;
  etch: string;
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

  const etching = useEtching(module.label);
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

        <mesh position={[0, 0.305, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[baseSize, baseSize]} />
          <meshBasicMaterial color={etch} alphaMap={etching} transparent opacity={0.85} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Keeps each label standing on its chip: projects the chip to the screen once
 * a frame and writes the transform straight to the element. The labels are
 * ordinary page content (below), so they restyle and update like the rest.
 */
function LabelTracker({ modules, layer }: { modules: BoardModule[]; layer: RefObject<HTMLUListElement | null> }) {
  const tops = useMemo(() => modules.map((m) => mapPosTo3D(m.position.x, m.position.y).setY(1.4)), [modules]);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const items = layer.current?.children;
    if (!items) return;
    tops.forEach((top, i) => {
      const el = items[i] as HTMLElement | undefined;
      if (!el) return;
      v.copy(top).project(camera);
      el.style.transform = `translate3d(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px, 0)`;
      el.style.visibility = v.z < 1 ? "visible" : "hidden";
    });
  });
  return null;
}

/** Name and live number on a leader line. Screen-sized, so always readable. */
function ChipLabel({
  module,
  isHovered,
  setHovered,
  onNavigate,
  compact,
}: {
  module: BoardModule;
  isHovered: boolean;
  setHovered: (id: string | null) => void;
  onNavigate: (screen: string) => void;
  compact: boolean;
}) {
  // Right-hand labels grow leftwards, so they never run off the page
  const { x } = module.position;
  const side = x > 60 ? "right-0 items-end" : x > 40 ? "left-0 -translate-x-1/2 items-center" : "left-0 items-start";
  return (
    <li className="absolute left-0 top-0" style={{ visibility: "hidden" }}>
      <div className={`absolute bottom-0 flex flex-col ${side}`}>
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onNavigate(module.screen)}
          onPointerEnter={() => setHovered(module.id)}
          onPointerLeave={() => setHovered(null)}
          className={`pointer-events-auto block whitespace-nowrap rounded-[2px] border text-left transition-colors ${
            compact ? "px-1.5 py-1" : "px-2.5 py-1.5"
          } ${isHovered ? "border-signal bg-signal-fill text-signal-ink" : "border-line-strong bg-surface-1 text-ink"}`}
        >
          <span className={`block font-semibold leading-tight ${compact ? "text-[12px]" : "text-[14.5px]"}`}>{module.label}</span>
          {module.value && !compact && (
            <span className={`block text-[13.5px] leading-tight ${isHovered ? "" : module.alert ? "font-semibold text-signal" : "text-ink-2"}`}>
              {module.value}
            </span>
          )}
        </button>
        <span className={`block w-0.5 ${compact ? "h-4" : "h-9"} ${isHovered ? "bg-signal" : "bg-ink-3"}`} />
      </div>
    </li>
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
  inset,
  hold,
}: {
  /** Leave the camera alone (it is diving) */
  hold: boolean;
  onDistance: (d: number) => void;
  view?: readonly [number, number, number];
  inset: SceneInset;
}) {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  // Re-fit once OrbitControls registers itself as the default controls
  const controlsReady = useThree((s) => Boolean(s.controls));
  const { top, right, bottom, left } = inset;
  useEffect(() => {
    if (hold) return;
    const cam = get().camera as THREE.PerspectiveCamera;
    const { width, height } = size;
    // The part of the canvas nothing covers
    const freeW = Math.max(120, width - left - right);
    const freeH = Math.max(120, height - top - bottom);
    const slope = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    // Fit the spread of modules and their labels (about 85% of the board), not
    // the bare board edges, so phones keep the map as large as it can be
    const fitW = (BOARD_WIDTH * 0.86) / 2 / (slope * (width / Math.max(1, height)) * (freeW / width));
    const fitH = CAMERA_BASE * (freeH < height ? (0.94 * height) / freeH : 1);
    const dist = Math.max(fitH, fitW);
    // Slide the picture so the board sits in the middle of the free part
    const dx = (left - right) / 2;
    const dy = (top - bottom) / 2;
    if (dx || dy) cam.setViewOffset(width, height, -dx, -dy, width, height);
    else cam.clearViewOffset();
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
  }, [get, size, onDistance, controlsReady, view, hold, top, right, bottom, left]);
  return null;
}

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>;

const SWAY = 0.2; // radians the camera drifts to either side

/**
 * Slow drift. The original kept turning, which in time put the front row at
 * the back; this swings gently around wherever you last left the camera, so
 * the map stays where you learned it.
 */
function Drift({ moving }: { moving: boolean }) {
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const home = useRef(0);
  useEffect(() => {
    if (!controls) return;
    const settle = () => {
      home.current = controls.getAzimuthalAngle();
    };
    controls.addEventListener("end", settle);
    return () => controls.removeEventListener("end", settle);
  }, [controls]);
  useFrame((state) => {
    const controls = state.controls as unknown as OrbitControlsImpl | null;
    if (!controls || !moving) return;
    const away = controls.getAzimuthalAngle() - home.current;
    if (away > SWAY) controls.autoRotateSpeed = Math.abs(controls.autoRotateSpeed);
    else if (away < -SWAY) controls.autoRotateSpeed = -Math.abs(controls.autoRotateSpeed);
  });
  return null;
}

/** Flies the camera down into the picked chip, then hands over to the page. */
function Dive({ target, onArrive }: { target: THREE.Vector3; onArrive: () => void }) {
  const get = useThree((s) => s.get);
  const arrive = useRef(onArrive);
  useEffect(() => {
    arrive.current = onArrive;
  }, [onArrive]);
  useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera;
    const controls = get().controls as unknown as OrbitControlsImpl | null;
    if (controls) controls.enabled = false;
    const from = cam.position.clone();
    const lookFrom = controls ? controls.target.clone() : new THREE.Vector3();
    const to = target.clone().add(new THREE.Vector3(0, 3.2, 1.1));
    const look = new THREE.Vector3();
    const offset = cam.view ? { x: cam.view.offsetX, y: cam.view.offsetY } : { x: 0, y: 0 };
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - t0) / DIVE_MS);
      const k = t * t * (3 - 2 * t);
      cam.position.lerpVectors(from, to, k);
      look.lerpVectors(lookFrom, target, Math.min(1, k * 1.4));
      cam.lookAt(look);
      const { width, height } = get().size;
      cam.setViewOffset(width, height, offset.x * (1 - k), offset.y * (1 - k), width, height);
      get().invalidate();
      if (t < 1) raf = requestAnimationFrame(step);
      else arrive.current();
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      if (controls) controls.enabled = true;
    };
  }, [get, target]);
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
  inset = NO_INSET,
  onDive,
}: MotherboardSceneProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLUListElement>(null);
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
  const look = MASK_LOOK[useThemeStore((s) => s.resolvedTheme)];
  const [diving, setDiving] = useState<{ screen: string; at: THREE.Vector3 } | null>(null);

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

  /** Dive into the chip first; without motion, just go. */
  const pick = (screen: string) => {
    const m = modules.find((x) => x.screen === screen);
    if (!moving || !m) return onNavigate(screen);
    if (diving) return;
    onDive?.();
    setDiving({ screen, at: mapPosTo3D(m.position.x, m.position.y) });
  };

  const arrive = () => {
    if (!diving) return;
    onNavigate(diving.screen);
    // Still here after a while (a demo, or a page that failed to open): come back up
    window.setTimeout(() => setDiving(null), 2500);
  };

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

  const aberration = useMemo(() => new THREE.Vector2(0.0026, 0.0026), []);

  return (
    <div
      ref={wrap}
      className="relative h-full w-full overflow-hidden"
      style={{ touchAction: compact ? "pan-y" : "none", background: look.page }}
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
        <CameraFit onDistance={onDistance} view={view} inset={inset} hold={Boolean(diving)} />
        <Drift moving={moving && !diving} />
        <LabelTracker modules={modules} layer={labels} />
        {diving && <Dive target={diving.at} onArrive={arrive} />}

        <color attach="background" args={[look.page]} />
        <fog attach="fog" args={[look.page, look.fog[0] + fogShift, look.fog[1] + fogShift]} />

        <ambientLight intensity={look.ambient} />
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
              mixStrength={look.mirror}
              roughness={0.15}
              depthScale={1}
              minDepthThreshold={0.5}
              maxDepthThreshold={1.2}
              color={look.ground}
              metalness={look.metal}
              mirror={0}
            />
            <Edges color="#333" threshold={1} />
          </mesh>

          <CopperField look={look} compact={compact} />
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

          <ChipLeads modules={modules} />
          {modules.map((m) => (
            <ChipModule
              key={m.id}
              module={m}
              onNavigate={pick}
              isHovered={hoveredModule === m.id}
              setHovered={setHoveredModule}
              isCentral={m.id === CENTRAL}
              etch={look.etch}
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
          autoRotate={moving && !diving}
          autoRotateSpeed={0.35}
        />

        <EffectComposer enableNormalPass={false}>
          <Bloom luminanceThreshold={look.bloom} mipmapBlur intensity={1.5} radius={0.5} />
          <ChromaticAberration offset={aberration} radialModulation modulationOffset={0.32} />
          <Vignette eskil={false} offset={0.1} darkness={look.vignette} />
        </EffectComposer>
      </Canvas>

      {/* The page offers the same routes to keyboards and screen readers */}
      <ul
        ref={labels}
        aria-hidden
        className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${diving ? "opacity-0" : ""}`}
      >
        {modules.map((m) => (
          <ChipLabel
            key={m.id}
            module={m}
            isHovered={hoveredModule === m.id}
            setHovered={setHoveredModule}
            onNavigate={pick}
            compact={compact}
          />
        ))}
      </ul>
    </div>
  );
}
