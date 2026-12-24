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
 * - Repeated parts are instanced once and never touched again.
 * - Phones: a lighter reflector.
 *
 * What keeps it steady (each of these used to show as a flicker):
 * - No shader may output Infinity or NaN. Bloom spreads one bad pixel over the
 *   whole picture, which turns that frame black (see DUST_FRAGMENT).
 * - The effects never re-render with the scene; rebuilding them recompiles them.
 * - The number of lights never changes; a new one recompiles every material.
 * - Surfaces that share a plane get a fixed order, so they can't fight for it.
 *
 * The camera and every gesture live in BoardCamera.
 */

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { BakeShadows, Edges, Line, MeshReflectorMaterial, PerformanceMonitor, useCursor } from "@react-three/drei";
import { Bloom, ChromaticAberration, EffectComposer, Vignette } from "@react-three/postprocessing";
import type { EffectComposer as ComposerImpl } from "postprocessing";
import * as THREE from "three";
import { BoardCamera, NO_INSET, type SceneInset } from "./BoardCamera";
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

export type { SceneInset };

interface MotherboardSceneProps {
  modules: BoardModule[];
  onNavigate: (screen: string) => void;
  hoveredModule: string | null;
  setHoveredModule: (id: string | null) => void;
  /** Phones: lighter reflector, smaller labels, page scroll shared with the board */
  compact?: boolean;
  /** Stop the auto-orbit and packets (stories) */
  paused?: boolean;
  /** The page's own decision, which outranks the computer's reduced-motion setting. Left out, that setting decides */
  motion?: "on" | "off";
  /** Direction the camera looks from; the default is the original isometric view */
  view?: readonly [number, number, number];
  inset?: SceneInset;
  /** Called when a chip is picked, as the camera starts to dive */
  onDive?: () => void;
  /** Told when the user turns, zooms or moves the board, and when it is back home */
  onMoved?: (moved: boolean) => void;
  /** Change this number to fly back to the starting view */
  home?: number;
}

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
const RED = "#C4161A";
const WHITE = "#E5E7EB";
const WIRE_IDLE = "#4B5563";
const BORDER = "#a3191b";
const CENTRAL = "copilot";

/** Longest step an animation takes at once, in seconds. Coming back to the tab must not skip ahead. */
const MAX_STEP = 0.05;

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

/**
 * A packet running along a cable with its own light. It fades in at one chip
 * and out at the other, so the loop has no visible seam. Idle cables keep an
 * unlit packet: adding a light later would recompile every material.
 */
function DataPacket({ path, speed, offset, on, moving }: { path: THREE.CatmullRomCurve3; speed: number; offset: number; on: boolean; moving: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  // Reused every frame: no garbage while animating
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), q: new THREE.Quaternion() }), []);
  const phase = useRef(offset);
  const power = useRef(on ? 1 : 0);

  useFrame((_, delta) => {
    if (!ref.current || !light.current) return;
    const dt = Math.min(delta, MAX_STEP);
    // Paused, frames are still drawn while the board is dragged. Hold the packet then too
    if (moving) phase.current = (phase.current + dt * speed * 0.8) % 1;
    power.current += ((on ? 1 : 0) - power.current) * Math.min(1, dt * 10);
    // Even pace along the cable, bends included
    path.getPointAt(phase.current, tmp.p);
    path.getTangentAt(phase.current, tmp.t);
    tmp.q.setFromUnitVectors(UP, tmp.t);
    ref.current.position.copy(tmp.p);
    ref.current.quaternion.copy(tmp.q);
    const fade = power.current * Math.min(1, Math.min(phase.current, 1 - phase.current) / 0.08);
    // Never quite zero: a flat matrix can't be inverted for the normals
    ref.current.scale.setScalar(Math.max(0.001, fade));
    light.current.intensity = 5 * fade;
  });

  return (
    <mesh ref={ref} scale={0.001}>
      <boxGeometry args={[0.1, 0.1, 0.4]} />
      <meshBasicMaterial color={WHITE} toneMapped={false} />
      <pointLight ref={light} distance={3} decay={2} color={RED} intensity={0} />
    </mesh>
  );
}

const WireBundle = memo(function WireBundle({
  from,
  to,
  active,
  hot,
  offset,
  order,
  moving,
}: {
  /** Board positions in percent. Plain numbers, so new live values don't rebuild the cable */
  from: string;
  to: string;
  active: boolean;
  /** The module at the far end is hovered */
  hot: boolean;
  offset: number;
  /** Which cable lies on top where several share a run */
  order: number;
  /** Packets run; false holds them in place */
  moving: boolean;
}) {
  const curve = useMemo(() => {
    const [a, b] = [from, to].map((at) => at.split(",").map(Number));
    return createHardcorePath(mapPosTo3D(a[0], a[1]), mapPosTo3D(b[0], b[1]));
  }, [from, to]);
  const sheath = useMemo(() => new THREE.TubeGeometry(curve, 128, 0.08, 12, false), [curve]);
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
        {/* Cables leave the core together. The depth offset (about a hundredth of
            a unit each) stops them shimmering through one another there */}
        <meshStandardMaterial
          color={hot ? "#3a0d0d" : WIRE_IDLE}
          roughness={0.4}
          metalness={0.6}
          polygonOffset
          polygonOffsetUnits={-100 * (hot ? 9 : order)}
        />
      </mesh>
      <mesh geometry={core}>
        <meshBasicMaterial
          color={hot ? RED : active ? WHITE : "#222"}
          transparent
          opacity={hot || active ? 1 : 0.2}
          toneMapped={false}
        />
      </mesh>
      <DataPacket path={curve} speed={hot ? 2.6 : 1.2} offset={offset} on={active || hot} moving={moving} />
    </group>
  );
});

/* -------------------------------------------------------------------------- */
/* Component field (instanced, seeded)                                        */
/* -------------------------------------------------------------------------- */

/** Where one copy of a part goes. `turn` is around the vertical axis, in radians. */
interface Part {
  pos: [number, number, number];
  turn?: number;
  scale?: number | [number, number, number];
}

/** Many copies of one part in a single draw call, placed once. Children: geometry, then material. */
function Parts({ items, children }: { items: Part[]; children: ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    items.forEach(({ pos, turn = 0, scale = 1 }, i) => {
      o.position.set(...pos);
      o.rotation.set(0, turn, 0);
      if (typeof scale === "number") o.scale.setScalar(scale);
      else o.scale.set(...scale);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    // Culling must use the placed copies, not the one at the origin
    mesh.computeBoundingSphere();
    invalidate();
  }, [items, invalidate]);
  return (
    <instancedMesh key={items.length} ref={ref} args={[undefined, undefined, items.length]} raycast={() => null}>
      {children}
    </instancedMesh>
  );
}

/** Drawn edges, held just in front of the faces they outline so they never break up. */
function Outline(props: { color: string; threshold?: number }) {
  return <Edges polygonOffset polygonOffsetUnits={-60} {...props} />;
}

const InstancedCapacitors = memo(function InstancedCapacitors() {
  const data = useMemo(() => {
    const r = rng(11);
    const items: Part[] = [];
    for (let i = 0; i < 40; i++) items.push({ pos: [-8 - (i % 5) * 0.5, 0.2, -6 - Math.floor(i / 5) * 0.5], scale: 1 });
    for (let i = 0; i < 40; i++) items.push({ pos: [8 + (i % 5) * 0.5, 0.2, -6 - Math.floor(i / 5) * 0.5], scale: 1 });
    for (let i = 0; i < 50; i++)
      items.push({ pos: [(r() - 0.5) * 30, 0.2, 10 + (r() - 0.5) * 4], scale: 0.8 + r() * 0.4 });
    return items;
  }, []);
  return (
    <Parts items={data}>
      <cylinderGeometry args={[0.15, 0.15, 0.4, 8]} />
      <meshStandardMaterial color="#333" metalness={0.8} roughness={0.2} />
    </Parts>
  );
});

const InstancedResistors = memo(function InstancedResistors() {
  const data = useMemo(() => {
    const r = rng(23);
    const items: Part[] = [];
    for (let i = 0; i < 300; i++) {
      const x = (r() - 0.5) * 35;
      const z = (r() - 0.5) * 20;
      const flip = r() > 0.5;
      if (Math.abs(x) < 6 && Math.abs(z) < 6) continue;
      items.push({ pos: [x, 0.05, z], turn: flip ? 0 : Math.PI / 2 });
    }
    return items;
  }, []);
  return (
    <Parts items={data}>
      <boxGeometry args={[0.2, 0.1, 0.1]} />
      <meshStandardMaterial color="#111" metalness={0.5} roughness={0.5} />
    </Parts>
  );
});

const InstancedChips = memo(function InstancedChips() {
  const data = useMemo(() => {
    const r = rng(37);
    const items: Part[] = [];
    for (let i = 0; i < 60; i++) {
      const x = (r() - 0.5) * 36;
      const z = (r() - 0.5) * 24;
      const s = 0.5 + r();
      if (Math.abs(x) < 8 && Math.abs(z) < 8) continue;
      items.push({ pos: [x, 0.1, z], scale: [s, 1, s] });
    }
    return items;
  }, []);
  return (
    <Parts items={data}>
      <boxGeometry args={[1, 0.2, 1]} />
      <meshStandardMaterial color="#080808" metalness={0.4} roughness={0.4} />
    </Parts>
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
    ctx.lineWidth = 2.8;
    ctx.lineJoin = "miter";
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
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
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
    const items: Part[] = [];
    for (const m of modules) {
      const size = (m.id === CENTRAL ? 3 : 2) + 0.4;
      const count = m.id === CENTRAL ? 12 : 8;
      const c = mapPosTo3D(m.position.x, m.position.y);
      for (let i = 0; i < count; i++) {
        const along = ((i + 0.5) / count - 0.5) * (size - 0.25);
        const out = size / 2 + 0.17;
        items.push(
          { pos: [c.x + along, 0.62, c.z + out] },
          { pos: [c.x + along, 0.62, c.z - out] },
          { pos: [c.x + out, 0.62, c.z + along], turn: Math.PI / 2 },
          { pos: [c.x - out, 0.62, c.z + along], turn: Math.PI / 2 },
        );
      }
    }
    return items;
  }, [modules]);
  return (
    <Parts items={leads}>
      <boxGeometry args={[0.13, 0.07, 0.42]} />
      <meshStandardMaterial color={GOLD} metalness={0.75} roughness={0.28} />
    </Parts>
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
    const scale = Math.min(0.125, 330 / Math.max(...widths));
    ctx.strokeStyle = "#fff";
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";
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
    ctx.arc(70, 446, 10, 0, Math.PI * 2);
    ctx.lineWidth = 4;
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

/** The twelve edges of a box, as pairs of points for a segmented line. */
function boxEdges([x, y, z]: [number, number, number], [w, h, d]: [number, number, number]) {
  const corner = (i: number): [number, number, number] => [x + (i & 1 ? w : -w) / 2, y + (i & 2 ? h : -h) / 2, z + (i & 4 ? d : -d) / 2];
  const points: [number, number, number][] = [];
  // Corners whose numbers differ in one bit share an edge
  for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) points.push(corner(i), corner(i | bit));
  return points;
}

/** Memory: four sticks with gold contacts, a red spine and five chips each. */
const RAM = (() => {
  const sticks = [-0.9, -0.3, 0.3, 0.9];
  const chips = sticks.flatMap((x) => [-2, -1, 0, 1, 2].map((z): Part => ({ pos: [x + 0.12, 0.8, z] })));
  return {
    sticks,
    contacts: sticks.map((x): Part => ({ pos: [x, 0.1, 0] })),
    spines: sticks.map((x): Part => ({ pos: [x, 1.62, 0] })),
    chips,
    chipEdges: chips.flatMap((c) => boxEdges(c.pos, [0.05, 0.8, 0.8])),
  };
})();

const RAMBank = memo(function RAMBank({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {RAM.sticks.map((x) => (
        <mesh key={x} position={[x, 0.8, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.2, 1.6, 6]} />
          <meshStandardMaterial color="#222" metalness={0.7} roughness={0.3} />
          <Outline color={BORDER} threshold={20} />
        </mesh>
      ))}
      <Parts items={RAM.contacts}>
        <boxGeometry args={[0.22, 0.2, 5.8]} />
        <meshStandardMaterial color="#D4AF37" metalness={1} roughness={0.2} />
      </Parts>
      <Parts items={RAM.spines}>
        <boxGeometry args={[0.22, 0.05, 6]} />
        <meshStandardMaterial color={RED} />
      </Parts>
      <Parts items={RAM.chips}>
        <boxGeometry args={[0.05, 0.8, 0.8]} />
        <meshStandardMaterial color="#111" />
      </Parts>
      <Line segments points={RAM.chipEdges} color="#333" lineWidth={1} polygonOffset polygonOffsetUnits={-60} raycast={() => null} />
    </group>
  );
});

/** Drawn rings on the fan: around the hub and along the housing */
const FAN_RINGS = [0.6, 2.18];

/** A fan whose blades turn just above a closed dark face, so chips beside it never show through. */
const CoolingFan = memo(function CoolingFan({ position, moving }: { position: [number, number, number]; moving: boolean }) {
  const blades = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (blades.current && moving) blades.current.rotation.y += Math.min(delta, MAX_STEP) * 10;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.48, 0]} castShadow>
        <cylinderGeometry args={[2.2, 2.2, 0.96, 48]} />
        <meshStandardMaterial color="#111" metalness={0.6} roughness={0.5} />
        <Outline color={BORDER} threshold={30} />
      </mesh>
      {/* Face, blades and rings each keep their own height: no two share a plane */}
      <mesh position={[0, 0.98, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.05, 48]} />
        <meshStandardMaterial color="#000" />
      </mesh>
      <group ref={blades} position={[0, 1.09, 0]}>
        <mesh>
          <cylinderGeometry args={[0.5, 0.5, 0.14, 24]} />
          <meshStandardMaterial color="#1c1c1c" metalness={0.6} roughness={0.5} />
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          // Each blade is pitched, so it catches the light as it comes round
          <group key={i} rotation={[0, i * ((Math.PI * 2) / 7), 0]}>
            <mesh position={[0, 0, 1.24]} rotation={[0, 0.25, 0.2]}>
              <boxGeometry args={[0.8, 0.03, 1.4]} />
              <meshStandardMaterial color="#2e2e2e" metalness={0.7} roughness={0.4} />
            </mesh>
          </group>
        ))}
      </group>
      {FAN_RINGS.map((r) => (
        <mesh key={r} position={[0, 1.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[r - 0.03, r + 0.03, 64]} />
          <meshStandardMaterial color="#555" />
        </mesh>
      ))}
    </group>
  );
});

const HEATSINK_FINS = Array.from({ length: 20 }, (_, i): Part => ({ pos: [-4.5 + i * 0.5, 1.2, -8] }));

const Heatsink = memo(function Heatsink() {
  return (
    <group>
      <mesh position={[0, 0.5, -8]} castShadow>
        <boxGeometry args={[10, 1, 3]} />
        <meshStandardMaterial color="#111" metalness={0.8} roughness={0.4} />
        <Outline color={BORDER} />
      </mesh>
      <Parts items={HEATSINK_FINS}>
        <boxGeometry args={[0.1, 0.8, 2.8]} />
        <meshStandardMaterial color="#050505" />
      </Parts>
    </group>
  );
});

/* -------------------------------------------------------------------------- */
/* Dust                                                                       */
/* -------------------------------------------------------------------------- */

const DUST_VERTEX = /* glsl */ `
  uniform float time;
  uniform float pixelRatio;
  attribute float size;
  attribute vec3 noise;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    p.y += sin(time + p.x * noise.x * 100.0) * 0.2;
    p.z += cos(time + p.x * noise.y * 100.0) * 0.2;
    p.x += cos(time + p.x * noise.z * 100.0) * 0.2;
    vec4 view = viewMatrix * p;
    gl_Position = projectionMatrix * view;
    gl_PointSize = size * 25.0 * pixelRatio / -view.z;
  }
`;

// The glow is 1 / distance from the centre. A pixel that lands exactly on the
// centre would be Infinity, blend to NaN, and bloom would then black out the
// whole frame, so the distance has a floor and the alpha stays within 0 and 1.
const DUST_FRAGMENT = /* glsl */ `
  void main() {
    float d = max(distance(gl_PointCoord, vec2(0.5)), 0.01);
    gl_FragColor = vec4(vec3(1.0), clamp((0.05 / d - 0.1) * 0.3, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Fifty motes of dust floating over the board. */
const Dust = memo(function Dust({ moving }: { moving: boolean }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const material = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ time: { value: 0 }, pixelRatio: { value: 1 } }), []);
  const { positions, noise, sizes } = useMemo(() => {
    const r = rng(53);
    return {
      positions: Float32Array.from({ length: 150 }, () => (r() - 0.5) * 30),
      noise: Float32Array.from({ length: 150 }, () => r()),
      sizes: new Float32Array(50).fill(2),
    };
  }, []);
  useFrame((_, delta) => {
    const u = material.current?.uniforms;
    if (!u) return;
    u.pixelRatio.value = dpr;
    // Its own clock: pausing holds the dust where it is
    if (moving) u.time.value += Math.min(delta, MAX_STEP) * 0.2;
  });
  return (
    <points raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-noise" args={[noise, 3]} />
        <bufferAttribute attach="attributes-size" args={[sizes, 1]} />
      </bufferGeometry>
      <shaderMaterial ref={material} args={[{ uniforms, vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT }]} transparent depthWrite={false} />
    </points>
  );
});

/* -------------------------------------------------------------------------- */
/* Ground and effects                                                         */
/* -------------------------------------------------------------------------- */

/** The mirror's own settings that drei keeps to itself */
type MirrorMaterial = THREE.Material & { tDiffuse: THREE.Texture | null };

/** The reflective board. */
const Ground = memo(function Ground({ look, compact }: { look: (typeof MASK_LOOK)[Mask]; compact: boolean }) {
  // drei draws the reflection without antialiasing and with 16-bit depth, and
  // the board then amplifies it: thin lines in it sparkle as the camera moves.
  // Smooth it and give it proper depth before its first frame.
  const steady = useCallback((material: MirrorMaterial | null) => {
    const target = material?.tDiffuse?.renderTarget;
    if (!target) return;
    target.samples = 4;
    if (target.depthTexture) target.depthTexture.type = THREE.UnsignedIntType;
    target.dispose();
  }, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]} receiveShadow>
      <planeGeometry args={[100, 100]} />
      <MeshReflectorMaterial
        // A new mirror strength or size makes a new target; the key gives it a new ref call
        key={`${look.mirror}-${compact}`}
        ref={steady as never}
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
  );
});

const ABERRATION = new THREE.Vector2(0.0026, 0.0026);

/**
 * Bloom, chromatic aberration and vignette. Memoised on purpose: the composer
 * tears down and recompiles its passes whenever it gets new children, which
 * would happen on every hover if it rendered along with the scene.
 */
const Effects = memo(function Effects({ bloom, vignette }: { bloom: number; vignette: number }) {
  const composer = useRef<ComposerImpl>(null);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  // The composer follows the canvas size by itself, but not the pixel ratio
  useLayoutEffect(() => {
    composer.current?.setSize(size.width, size.height);
  }, [size, dpr]);
  return (
    <EffectComposer ref={composer} enableNormalPass={false}>
      <Bloom luminanceThreshold={bloom} mipmapBlur intensity={1.5} radius={0.5} />
      <ChromaticAberration offset={ABERRATION} radialModulation modulationOffset={0.32} />
      <Vignette eskil={false} offset={0.1} darkness={vignette} />
    </EffectComposer>
  );
});

/** Shows the canvas once a finished frame is on it, and repairs it if the phone drops its graphics memory. */
function Reveal() {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const frames = useRef(0);
  useFrame((state) => {
    // Two frames: the first one draws, the second proves it was shown
    if (++frames.current === 2) state.gl.domElement.style.opacity = "1";
    else if (frames.current < 2) invalidate();
  });
  useEffect(() => {
    const el = gl.domElement;
    const restore = () => {
      // The baked shadows went with the old context
      gl.shadowMap.needsUpdate = true;
      invalidate();
    };
    el.addEventListener("webglcontextrestored", restore);
    return () => el.removeEventListener("webglcontextrestored", restore);
  }, [gl, invalidate]);
  return null;
}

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
    if (group.current) group.current.scale.lerp(isHovered ? HOVER_SCALE : ONE, 1 - Math.exp(-5 * Math.min(delta, MAX_STEP)));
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
        <Outline color="#555" />
      </mesh>

      <group
        ref={group}
        position={[0, 0.5, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onNavigate(module.screen);
        }}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          // A drag or a finger passing over is not a hover; lighting chips then reads as flicker
          if (e.nativeEvent.buttons || e.pointerType === "touch") return;
          setHovered(module.id);
        }}
        onPointerOut={() => setHovered(null)}
      >
        <mesh castShadow receiveShadow>
          <boxGeometry args={[baseSize, 0.6, baseSize]} />
          <meshStandardMaterial color="#111111" roughness={0.1} metalness={0.8} envMapIntensity={2} />
          <Outline color={isHovered ? RED : BORDER} threshold={15} />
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
 * a frame, after the camera has moved, and writes the transform straight to the element. The labels are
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
          onPointerEnter={(e) => e.pointerType !== "touch" && !e.buttons && setHovered(module.id)}
          onPointerLeave={() => setHovered(null)}
          className={`pointer-events-auto block whitespace-nowrap select-none rounded-[2px] border text-left transition-colors [-webkit-touch-callout:none] active:border-signal ${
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
        <span className={`block w-px ${compact ? "h-4" : "h-9"} ${isHovered ? "bg-signal" : "bg-ink-3"}`} />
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
    const k = 1 - Math.exp(-8 * Math.min(delta, MAX_STEP));
    if (target) l.position.lerp(target, k);
    l.intensity += ((target ? 9 : 0) - l.intensity) * k;
  });
  return <pointLight ref={light} position={[0, 2.5, 0]} intensity={0} distance={9} decay={2} color={RED} />;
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
  motion,
  view,
  inset = NO_INSET,
  onDive,
  onMoved,
  home = 0,
}: MotherboardSceneProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLUListElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [systemReduced, setSystemReduced] = useState(false);
  const reduced = systemReduced && motion !== "on";
  const [dpr, setDpr] = useState(1.5);
  const [pageScrolls, setPageScrolls] = useState(false);
  const look = MASK_LOOK[useThemeStore((s) => s.resolvedTheme)];
  const [diving, setDiving] = useState<{ screen: string; at: THREE.Vector3 } | null>(null);

  // Render nothing while off screen or in a background tab
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => setOnScreen(entries[entries.length - 1].isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    const onVis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = () => setSystemReduced(mq.matches);
    onMq();
    mq.addEventListener("change", onMq);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      mq.removeEventListener("change", onMq);
    };
  }, []);

  // Where the page is longer than the screen, vertical swipes must scroll it
  useEffect(() => {
    const check = () => setPageScrolls(document.documentElement.scrollHeight > window.innerHeight + 4);
    const ro = new ResizeObserver(check);
    ro.observe(document.body);
    window.addEventListener("resize", check);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", check);
    };
  }, []);

  const moving = !reduced && !paused && motion !== "off";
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
    return modules
      .filter((m) => m.id !== CENTRAL)
      .map((m, i) => ({
        id: m.id,
        from: `${central.position.x},${central.position.y}`,
        to: `${m.position.x},${m.position.y}`,
        active: m.status !== "idle",
        offset: (i * 0.137) % 1,
        order: i,
      }));
  }, [modules]);

  const hoverTarget = useMemo(() => {
    const m = modules.find((x) => x.id === hoveredModule);
    if (!m) return null;
    const v = mapPosTo3D(m.position.x, m.position.y);
    v.y = 2.5;
    return v;
  }, [modules, hoveredModule]);

  return (
    <div
      ref={wrap}
      className="relative h-full w-full overflow-hidden"
      style={{ touchAction: compact || pageScrolls ? "pan-y" : "none", background: look.page }}
    >
      <Canvas
        shadows
        frameloop={frameloop}
        dpr={[1, dpr]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ position: [0, 35, 30], fov: 30, near: 1, far: 200 }}
        onPointerMissed={() => setHoveredModule(null)}
        onCreated={({ gl }) => {
          // Hidden until Reveal sees a finished frame
          gl.domElement.style.opacity = "0";
          gl.domElement.style.transition = "opacity 500ms ease-out";
        }}
      >
        {/* Only the pixel ratio adapts on weak GPUs; every effect stays on. It steps
            down once and stays there: going back up would flash the canvas in a loop */}
        <PerformanceMonitor bounds={() => [40, 1000]} onDecline={() => setDpr(1.25)} />
        <BoardCamera
          surface={wrap}
          view={view}
          inset={inset}
          compact={compact}
          moving={moving}
          reduced={reduced}
          dive={diving?.at ?? null}
          onArrive={arrive}
          fog={look.fog}
          home={home}
          onMoved={onMoved}
        />
        <LabelTracker modules={modules} layer={labels} />
        <Reveal />

        <color attach="background" args={[look.page]} />
        <fog attach="fog" args={[look.page, look.fog[0], look.fog[1]]} />

        <ambientLight intensity={look.ambient} />
        <directionalLight position={[10, 20, 5]} intensity={0.6} color="#ffffff" castShadow shadow-bias={-0.0001} />
        <pointLight position={[-20, 10, -20]} intensity={2} color={RED} distance={50} />
        <pointLight position={[20, 15, 20]} intensity={1} color="#e0f2fe" distance={50} />
        <HoverLight target={hoverTarget} />

        <Dust moving={moving} />

        <group>
          <Ground look={look} compact={compact} />
          <CopperField look={look} compact={compact} />
          <InstancedCapacitors />
          <InstancedResistors />
          <InstancedChips />

          <RAMBank position={[12, 0, 0]} />
          <CoolingFan position={[-12, 0, -8]} moving={moving} />
          <CoolingFan position={[-12, 0, 8]} moving={moving} />
          <Heatsink />

          {connections.map((c) => (
            <WireBundle
              key={c.id}
              from={c.from}
              to={c.to}
              active={c.active}
              hot={hoveredModule === c.id}
              offset={c.offset}
              order={c.order}
              moving={moving}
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
                <Outline color={BORDER} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.22, 0]}>
                <ringGeometry args={[3.8, 3.9, 32]} />
                <meshBasicMaterial color={RED} toneMapped={false} />
              </mesh>
            </group>
          )}
        </group>

        <BakeShadows />
        <Effects bloom={look.bloom} vignette={look.vignette} />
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
