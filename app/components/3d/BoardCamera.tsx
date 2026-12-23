"use client";

/**
 * BOARD CAMERA: one owner for everything that moves the view of the 3D board.
 *
 * - Fits the board into the part of the canvas the page leaves free.
 * - Mouse: drag turns and tilts, wheel zooms.
 * - Touch: one finger turns and tilts, two fingers pinch, twist and move. The
 *   board follows the fingers exactly and glides on when they let go. A
 *   vertical swipe is left to the browser wherever the page itself can scroll.
 * - Sways slowly when left alone, dives into a picked chip, flies home on ask.
 *
 * Nothing here goes through React state per frame, and the camera's matrices
 * are final before anything else in the frame reads them. That keeps the
 * reflection and the labels locked to the board instead of one frame behind.
 */

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

/** Pixels on each side of the canvas that the page covers with other things. */
export interface SceneInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSET: SceneInset = { top: 0, right: 0, bottom: 0, left: 0 };

/** The original framing: isometric, about 46 units away. */
const DEFAULT_VIEW = [0, 35, 30] as const;
const BASE_DISTANCE = Math.hypot(35, 30);
/** Width of the modules with their labels, in world units. Phones fit this, not the bare board. */
const FIT_WIDTH = 34.4;

const MIN_POLAR = Math.PI / 6;
const MAX_POLAR = Math.PI / 2.5;
/** Closest the camera may come, in world units */
const MIN_DISTANCE = 10;

/** How fast a glide settles, per second. Also turns release speed into glide length. */
const GLIDE = 7;
/** Furthest a flick may turn the board after release, in radians: a flick should not lose the front */
const MAX_FLING = 0.9;
/** Radians the idle sway reaches to either side, and its pace in radians of phase per second */
const SWAY = 0.2;
const SWAY_PACE = 0.18;
const DIVE_SECONDS = 0.62;

/** Pixels a pointer travels before a press counts as a drag */
const SLOP = { mouse: 4, touch: 8 };

/** Everything the user can change. `zoom` is relative to the fitted distance. */
interface Pose {
  theta: number;
  phi: number;
  zoom: number;
  x: number;
  z: number;
}
const AXES = ["theta", "phi", "zoom", "x", "z"] as const;

const clamp = THREE.MathUtils.clamp;

/** Past a limit, follow at a quarter of the distance: resistance, not a wall. */
const soften = (v: number, lo: number, hi: number) => (v < lo ? lo - (lo - v) * 0.25 : v > hi ? hi + (v - hi) * 0.25 : v);

interface BoardCameraProps {
  /** The element that takes the gestures: canvas and labels together */
  surface: RefObject<HTMLElement | null>;
  view?: readonly [number, number, number];
  inset: SceneInset;
  /** Phones: the wheel scrolls the page and swipes turn the board more gently */
  compact: boolean;
  /** Idle sway on */
  moving: boolean;
  /** Skip glides and flights */
  reduced: boolean;
  /** Chip to dive into; null flies back out */
  dive: THREE.Vector3 | null;
  onArrive: () => void;
  /** Fog range at the original distance; pushed back by as much as the camera is */
  fog: readonly [near: number, far: number];
  /** Change this number to fly back to the starting view */
  home: number;
  /** Tells the page whether the user has moved the view */
  onMoved?: (moved: boolean) => void;
}

export function BoardCamera({ surface, view = DEFAULT_VIEW, inset, compact, moving, reduced, dive, onArrive, fog, home, onMoved }: BoardCameraProps) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);

  // The latest props, readable from listeners that are attached only once
  const live = useRef({ compact, reduced, onArrive, onMoved, inset });
  useEffect(() => {
    live.current = { compact, reduced, onArrive, onMoved, inset };
  });

  const start = useMemo<Pose>(() => {
    const s = new THREE.Spherical().setFromCartesianCoords(...view);
    return { theta: s.theta, phi: s.phi, zoom: 1, x: 0, z: 0 };
  }, [view]);

  /** Mutable state of the rig. `shown` is on screen, `goal` is where it is heading. */
  const rig = useRef({
    shown: { ...start },
    goal: { ...start },
    /** Speed of each axis while dragging, per second */
    speed: { theta: 0, phi: 0, zoom: 0, x: 0, z: 0 } as Pose,
    held: false,
    moved: false,
    swayPhase: 0,
    /** 0..1, eases the sway back in after the user lets go */
    swayRamp: 1,
    /** 0 is the normal view, 1 is right above the picked chip */
    diveT: 0,
    diveAt: new THREE.Vector3(),
    arrived: false,
    /** Fitted distance for the current canvas */
    distance: BASE_DISTANCE,
    /** Size, inset and dive the projection was last built for */
    lens: "",
  });

  // Scratch vectors, reused every frame
  const tmp = useMemo(() => ({ look: new THREE.Vector3(), over: new THREE.Vector3(), offset: new THREE.Vector3() }), []);

  // A new viewpoint, or the page asking for the start view: glide there the short way round
  useEffect(() => {
    const r = rig.current;
    r.shown.theta = start.theta + THREE.MathUtils.euclideanModulo(r.shown.theta - start.theta + Math.PI, Math.PI * 2) - Math.PI;
    r.goal = { ...start };
    if (r.moved) live.current.onMoved?.(false);
    r.moved = false;
    invalidate();
  }, [start, home, invalidate]);

  // On demand (reduced motion, paused) a changed prop needs a frame of its own.
  // The second one catches labels that mount after the first.
  useEffect(() => {
    invalidate();
    const settle = window.setTimeout(() => invalidate(), 300);
    return () => window.clearTimeout(settle);
  }, [inset, dive, moving, invalidate]);

  /* ---------------------------------------------------------------- input */
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const r = rig.current;
    const fingers = new Map<number, { x: number; y: number }>();
    let from = { x: 0, y: 0 };
    let dragging = false;
    let swallowClick = false;
    let lastMove = 0;

    const camera = () => get().camera as THREE.PerspectiveCamera;
    /** World units per pixel at the point the camera looks at */
    const unitsPerPixel = (zoom: number) =>
      (2 * r.distance * zoom * Math.tan(THREE.MathUtils.degToRad(camera().fov) / 2)) / Math.max(1, get().size.height);
    const zoomRange = (): [number, number] => [MIN_DISTANCE / r.distance, Math.max(50 / r.distance, 1.15)];

    /** Where the drag has got to, without the resistance at the limits */
    const raw: Pose = { ...r.shown };

    /** Middle, spread and angle of the first two fingers */
    const pinch = () => {
      const [a, b] = Array.from(fingers.values());
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), angle: Math.atan2(b.y - a.y, b.x - a.x) };
    };

    /** Take hold of the board exactly where it is on screen now. */
    const grab = () => {
      // Fold the sway into the pose, so stopping it doesn't move the picture
      r.shown.theta += SWAY * Math.sin(r.swayPhase);
      r.swayPhase = 0;
      Object.assign(raw, r.shown);
      Object.assign(r.goal, r.shown);
      for (const axis of AXES) r.speed[axis] = 0;
      r.held = true;
    };

    const beginDrag = () => {
      grab();
      dragging = true;
      swallowClick = true;
      // Captured pointers keep reporting outside the canvas, and stop hovering chips on the way
      for (const id of fingers.keys()) {
        try {
          el.setPointerCapture(id);
        } catch {
          // The pointer was lifted in the same instant
        }
      }
      el.style.cursor = "grabbing";
      if (!r.moved) {
        r.moved = true;
        live.current.onMoved?.(true);
      }
    };

    /** Put the dragged pose on screen and remember its speed for the release. */
    const follow = (time: number) => {
      const [near, far] = zoomRange();
      // The board can be moved further off centre the closer you are
      const roam = clamp(1.3 - raw.zoom, 0.25, 1);
      const next: Pose = {
        theta: raw.theta,
        phi: soften(raw.phi, MIN_POLAR, MAX_POLAR),
        zoom: soften(raw.zoom, near, far),
        x: soften(raw.x, -18 * roam, 18 * roam),
        z: soften(raw.z, -13 * roam, 13 * roam),
      };
      const dt = clamp((time - lastMove) / 1000, 0.004, 0.1);
      lastMove = time;
      for (const axis of AXES) {
        r.speed[axis] += ((next[axis] - r.shown[axis]) / dt - r.speed[axis]) * 0.4;
        r.shown[axis] = r.goal[axis] = next[axis];
      }
      invalidate();
    };

    /** Let go: glide on at the speed of the finger and settle inside the limits. */
    const release = (time: number, fling: boolean) => {
      dragging = false;
      r.held = false;
      r.swayRamp = 0;
      el.style.cursor = "";
      // A finger that rested before lifting is not a fling
      const carry = fling && !live.current.reduced && time - lastMove < 80 ? 1 / GLIDE : 0;
      const [near, far] = zoomRange();
      const { shown, goal, speed } = r;
      goal.theta = shown.theta + clamp(speed.theta * carry, -MAX_FLING, MAX_FLING);
      goal.phi = clamp(shown.phi + speed.phi * carry, MIN_POLAR, MAX_POLAR);
      goal.zoom = clamp(shown.zoom + speed.zoom * carry, near, far);
      const roam = clamp(1.3 - goal.zoom, 0.25, 1);
      goal.x = clamp(shown.x + speed.x * carry, -18 * roam, 18 * roam);
      goal.z = clamp(shown.z + speed.z * carry, -13 * roam, 13 * roam);
      invalidate();
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (fingers.size === 0) swallowClick = false;
      if (r.diveT > 0 || fingers.size >= 2) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      from = { x: e.clientX, y: e.clientY };
      lastMove = e.timeStamp;
      // A second finger is always a gesture; a first one may still be a tap or a scroll
      if (fingers.size === 2) beginDrag();
    };

    const onMove = (e: PointerEvent) => {
      const finger = fingers.get(e.pointerId);
      if (!finger) return;
      const touch = e.pointerType !== "mouse";
      if (!dragging) {
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < (touch ? SLOP.touch : SLOP.mouse)) return;
        beginDrag();
        // Start from here, so crossing the threshold doesn't jump
        finger.x = e.clientX;
        finger.y = e.clientY;
        lastMove = e.timeStamp;
        return;
      }

      if (fingers.size === 1) {
        const turn = (touch && live.current.compact ? 4 : Math.PI * 2) / Math.max(1, get().size.height);
        raw.theta -= (e.clientX - finger.x) * turn;
        raw.phi -= (e.clientY - finger.y) * turn;
        finger.x = e.clientX;
        finger.y = e.clientY;
      } else {
        const before = pinch();
        finger.x = e.clientX;
        finger.y = e.clientY;
        const after = pinch();
        const box = el.getBoundingClientRect();
        const { inset } = live.current;
        // The board's middle on screen; fingers are measured from it
        const midX = box.left + box.width / 2 + (inset.left - inset.right) / 2;
        const midY = box.top + box.height / 2 + (inset.top - inset.bottom) / 2;
        const was = unitsPerPixel(raw.zoom);
        raw.zoom *= before.gap / after.gap;
        const is = unitsPerPixel(raw.zoom);
        // Keep the spot between the fingers under the fingers
        const right = (before.x - midX) * was - (after.x - midX) * is;
        const down = ((before.y - midY) * was - (after.y - midY) * is) / Math.cos(raw.phi);
        const sin = Math.sin(raw.theta);
        const cos = Math.cos(raw.theta);
        raw.x += right * cos + down * sin;
        raw.z += -right * sin + down * cos;
        // Twist, taking the short way across the ±180° seam
        const twist = after.angle - before.angle;
        raw.theta += Math.atan2(Math.sin(twist), Math.cos(twist));
      }
      follow(e.timeStamp);
    };

    const onUp = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId) || !dragging) return;
      if (fingers.size > 0) {
        // One finger left on the board: it carries on turning it, from this pose
        Object.assign(raw, r.shown);
        for (const axis of AXES) r.speed[axis] = 0;
        return;
      }
      release(e.timeStamp, e.type === "pointerup");
    };

    /** The click that ends a drag must not open the chip under the pointer. */
    const onClick = (e: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      // On phone layouts the wheel belongs to the page; ctrl + wheel is a trackpad pinch
      if ((live.current.compact && !e.ctrlKey) || r.diveT > 0) return;
      e.preventDefault();
      // Lines or pages to pixels, capped so one notch of any mouse is one step
      const px = clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120);
      const [near, far] = zoomRange();
      r.goal.zoom = clamp(r.goal.zoom * Math.exp(px * (e.ctrlKey ? 0.01 : 0.0009)), near, far);
      if (!r.moved) {
        r.moved = true;
        live.current.onMoved?.(true);
      }
      invalidate();
    };

    /** Two fingers are ours: without this the browser scrolls and cancels the pinch. */
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    };

    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onTouch, { passive: false });
    el.addEventListener("touchmove", onTouch, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouch);
      el.removeEventListener("touchmove", onTouch);
      el.style.cursor = "";
      r.held = false;
    };
  }, [get, invalidate, surface]);

  /* ---------------------------------------------------------------- frame */
  // Priority -1: runs before the labels, the reflection and the effects
  useFrame((state, delta) => {
    const r = rig.current;
    const cam = state.camera as THREE.PerspectiveCamera;
    const { width, height } = state.size;
    // After a pause (hidden tab, on-demand frames) carry on, don't skip ahead
    const dt = Math.min(delta, 0.05);
    const { shown, goal } = r;

    // Glide towards the goal. While held, the drag writes both itself.
    let settled = true;
    if (!r.held) {
      const k = reduced ? 1 : 1 - Math.exp(-GLIDE * dt);
      for (const axis of AXES) {
        const gap = goal[axis] - shown[axis];
        if (Math.abs(gap) > 1e-4) settled = false;
        shown[axis] += gap * k;
      }
    }

    // Idle sway around wherever the view was left, easing in over two seconds
    if (moving && !r.held && !dive) {
      r.swayRamp = Math.min(1, r.swayRamp + dt / 2);
      r.swayPhase -= SWAY_PACE * r.swayRamp * dt;
    }

    // Dive in, or back out along the same path
    if (dive) r.diveAt.copy(dive);
    else r.arrived = false;
    r.diveT = clamp(r.diveT + (dive ? dt : -dt) / DIVE_SECONDS, 0, 1);
    const k = r.diveT * r.diveT * (3 - 2 * r.diveT);

    // Fit the board into the part of the canvas nothing covers
    const freeW = Math.max(120, width - inset.left - inset.right);
    const freeH = Math.max(120, height - inset.top - inset.bottom);
    const slope = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const fitW = FIT_WIDTH / 2 / (slope * (freeW / Math.max(1, height)));
    const fitH = BASE_DISTANCE * (freeH < height ? (0.94 * height) / freeH : 1);
    r.distance = Math.max(fitH, fitW);

    // Slide the picture so the board sits in the middle of that part
    const dx = ((inset.left - inset.right) / 2) * (1 - k);
    const dy = ((inset.top - inset.bottom) / 2) * (1 - k);
    const lens = `${width},${height},${dx},${dy}`;
    if (lens !== r.lens) {
      r.lens = lens;
      cam.setViewOffset(width, height, -dx, -dy, width, height);
    }

    // Place the camera on its orbit, then blend towards the dive
    tmp.look.set(shown.x, 0, shown.z);
    cam.position.setFromSphericalCoords(r.distance * shown.zoom, shown.phi, shown.theta + SWAY * Math.sin(r.swayPhase)).add(tmp.look);
    if (k > 0) {
      cam.position.lerp(tmp.over.copy(r.diveAt).add(tmp.offset.set(0, 3.2, 1.1)), k);
      tmp.look.lerp(r.diveAt, Math.min(1, k * 1.4));
    }
    cam.lookAt(tmp.look);
    cam.updateMatrixWorld();

    // Fog keeps its place relative to the board however far back the camera had to go
    if (state.scene.fog instanceof THREE.Fog) {
      state.scene.fog.near = fog[0] + r.distance - BASE_DISTANCE;
      state.scene.fog.far = fog[1] + r.distance - BASE_DISTANCE;
    }

    if (dive && r.diveT === 1 && !r.arrived) {
      r.arrived = true;
      live.current.onArrive();
    }
    // On demand, keep drawing until everything has come to rest
    if (!settled || (r.diveT > 0 && !r.arrived)) state.invalidate();
  }, -1);

  return null;
}
