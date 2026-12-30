// The players drawn as live 3D figures: the skinned model and its moves made
// in Blender (pipeline/anim/export_glb.py, served as anim/player3d.json), posed
// for every frame of a play from the track build.ts works out. The same
// figure plays every club and every official; each wears its own colors,
// number and build (from the player's real height and weight).
//
// The camera looks down at the field from 60 degrees, the angle the sprites
// were drawn from, over the field drawing's own flat measure: the ground is
// stretched toward the camera so every spot lands exactly where the SVG field
// has it. Nothing here touches the game's dice: what a player is doing comes
// from the track alone, and variety from `frac`-style hashes of his slot.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { PLAYER_BY_ID } from "../../engine/league";
import { TEAM_COLORS } from "../../engine/teamColors";
import { ACT, type Track } from "./book";

const TILT = (60 * Math.PI) / 180;
const SIN = Math.sin(TILT), COS = Math.cos(TILT);
const H = 533, MID = H / 2;
/** Field-drawing units a metre of the model, drawn larger than life (as the sprites were) to be told apart. */
const FIG = (10 / 0.9144) * 1.75;
/** Ball height: drawing units a yard up. */
const UP = 11;

export interface Model3D { scene: THREE.Object3D; clips: Map<string, THREE.AnimationClip>; ball: THREE.Object3D }

const loading = new Map<string, Promise<Model3D | null>>();
/** Why a model couldn't be had, in words the owner can pass on. */
const problems = new Map<string, string>();
export const modelProblem = (url = "anim/player-hd.json") => problems.get(url) ?? null;

/** The Blender model, fetched once. Null when it can't be had or the browser has no WebGL. */
export function playerModel(): Promise<Model3D | null> {
  return loadModel("anim/player3d.json");
}

/** The broadcast player (pipeline/anim/player_hd.py): MakeHuman's body under pads and uniform, on the same skeleton and moves. */
export function hdModel(): Promise<Model3D | null> {
  return loadModel("anim/player-hd.json");
}

/**
 * The model ships as glTF JSON with its buffer inlined as a base64 data URI (the artifact's file list refuses .glb).
 * The loader would fetch that data URI, which a page's content policy may block, so the buffer is decoded here and
 * the whole thing handed over as one binary glTF (GLB) instead.
 */
export function toGlb(text: string): ArrayBuffer {
  const json = JSON.parse(text) as { buffers?: { uri?: string; byteLength: number }[] };
  const buf = json.buffers?.[0];
  const m = buf?.uri ? /^data:[^;]*;base64,(.*)$/.exec(buf.uri) : null;
  if (!buf || !m || json.buffers!.length !== 1) return new TextEncoder().encode(text).buffer as ArrayBuffer;
  const raw = atob(m[1]);
  delete buf.uri;
  const head = new TextEncoder().encode(JSON.stringify(json));
  const jLen = Math.ceil(head.length / 4) * 4, bLen = Math.ceil(raw.length / 4) * 4;
  const out = new ArrayBuffer(12 + 8 + jLen + 8 + bLen);
  const dv = new DataView(out), bytes = new Uint8Array(out);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.byteLength, true);
  dv.setUint32(12, jLen, true); dv.setUint32(16, 0x4e4f534a, true);
  bytes.set(head, 20);
  for (let i = head.length; i < jLen; i++) bytes[20 + i] = 0x20;
  const b0 = 20 + jLen;
  dv.setUint32(b0, bLen, true); dv.setUint32(b0 + 4, 0x004e4942, true);
  for (let i = 0; i < raw.length; i++) bytes[b0 + 8 + i] = raw.charCodeAt(i);
  return out;
}

function loadModel(url: string): Promise<Model3D | null> {
  let p = loading.get(url);
  if (!p) loading.set(url, (p = (async () => {
    const fail = (why: string) => { problems.set(url, why); loading.delete(url); return null; };
    try {
      const probe = document.createElement("canvas");
      const ctx = probe.getContext("webgl2") ?? probe.getContext("webgl");
      if (!ctx) return fail("this browser has no WebGL (3D graphics) available");
      (ctx as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext();
      const res = await fetch(url);
      if (!res.ok) return fail(`the model file didn't load (${res.status})`);
      const gltf = await new GLTFLoader().parseAsync(toGlb(await res.text()), "");
      const ball = gltf.scene.getObjectByName("football");
      const player = gltf.scene.getObjectByName("player");
      if (!ball || !player) return fail("the model file is incomplete");
      ball.removeFromParent();
      ball.position.set(0, 0, 0);
      problems.delete(url);
      return { scene: player, clips: new Map(gltf.animations.map((c) => [c.name, c])), ball };
    } catch (e) {
      return fail(e instanceof Error ? e.message : String(e));
    }
  })()));
  return p;
}

// ---- What each player is doing, frame by frame ----

/** How a clip's clock runs: by distance covered (strides, yards a cycle), or by time since it began. */
interface Seg { from: number; clip: string; stride: number; back: boolean; start: number; rate: number; loop: boolean }

const STRIDE: Record<string, number> = { walk: 1.5, jog: 2.5, run: 3.7, sprint: 4.4, lumber: 2.7, carry: 3.7, carry2: 3.5, backpedal: 1.7, dropback: 1.5, shuffle: 1.4 };
/** The moves that leave a man on the ground. */
const DOWN = new Set(["prone", "tackled", "tackledside", "tackle", "tacklelow", "dive"]);
const THROWS = new Set(["throw", "throwdeep", "throwquick"]);
/** One-shot moves that play out once started (their length in the clip's 30 frames a second), unless he goes down. */
const HOLD: Record<string, number> = { juke: 15, spin: 14, stiffarm: 18, cut: 12, swat: 14 };
const LOOPS = new Set(["athletic", "zone", "pocket", "breakdown", "dropback", "carry2", "idle", "walk", "jog", "run", "sprint", "lumber", "carry", "backpedal", "shuffle", "passset", "block", "rush", "bullrush", "stance3", "stance2", "ready", "under", "gun", "fourpt", "handsknees", "press", "off", "deep", "hold", "hips", "prone", "supine", "dance", "flex", "cheer", "ref_incomplete"]);

export function hash(i: number, k: number): number {
  let h = (Math.imul(i + 11, 2654435761) ^ Math.imul(k + 3, 40503)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 8) / 16777216;
}

/** Heading on the drawing's ground for a move of (dx, dy) field yards. */
const headingOf = (dx: number, dy: number, stretch = SIN) => Math.atan2(dy / stretch, dx);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface Plan { segs: Seg[]; at: Int16Array; heading: Float32Array }

/** Works out, for one player, which move he is in each frame and which way he faces. */
/** Yards from player i to the nearest man on the other side (officials aside) at frame f. */
function nearest(t: Track, i: number, f: number): number {
  let best = Infinity;
  const x = t.pos[i][f * 2], y = t.pos[i][f * 2 + 1];
  for (let j = 0; j < t.pos.length; j++) {
    if (t.team[j] === 2 || t.team[j] === t.team[i]) continue;
    best = Math.min(best, Math.hypot(t.pos[j][f * 2] - x, t.pos[j][f * 2 + 1] - y));
  }
  return best;
}

/**
 * The frame the ball is dead: the carrier down, an official's signal (incomplete, first down, touchdown), or the end of
 * the play proper. Until then everyone not on the move stays in an athletic stance; after it, they can stand easy.
 */
const DEAD = new WeakMap<Track, number>();
export function deadAt(t: Track): number {
  const known = DEAD.get(t);
  if (known !== undefined) return known;
  const frames = t.pos[0].length / 2;
  let dead = t.playEnd ?? frames - 1;
  for (let f = t.snapAt ?? 0; f < dead; f++) {
    const h = t.holder[f];
    if (h >= 0 && t.act[h][f] === ACT.fall) { dead = f; break; }
    if (t.act.some((a, j) => t.team[j] === 2 && (a[f] === ACT.incomplete || a[f] === ACT.first || a[f] === ACT.cheer))) { dead = f; break; }
  }
  DEAD.set(t, dead);
  return dead;
}

/**
 * A man's stance before the snap, by his position and where he lines up (the broadcast stills): the offensive line
 * down in three-point stances, tackles on the defensive line in three or four, some edge rushers standing up,
 * linebackers and backs set with their hands on their thighs, corners pressed up on a receiver or off in their
 * backpedal stance, safeties deep standing tall, the quarterback under center or in the gun calling signals.
 */
export function setStance(t: Track, i: number, seed: number, group: string, line: boolean): string {
  if (t.team[i] === 2) return "hips";
  const s = t.snapAt ?? 0;
  const x = t.pos[i][s * 2], y = t.pos[i][s * 2 + 1];
  const off = Math.abs(x - t.ball[s * 3]), wide = Math.abs(y - t.ball[s * 3 + 1]);
  const r = hash(seed + i, 23);
  switch (group) {
    case "QB": return off < 2.2 ? "under" : "gun";
    case "OL": return "stance3";
    case "IDL": return r < 0.35 ? "fourpt" : "stance3";
    case "EDGE": return r < 0.3 ? "stance2" : "stance3";
    case "TE": {
      // On the line beside a tackle he gets down in a three-point stance more often than not.
      let tight = false;
      for (let j = 0; j < t.pos.length; j++) {
        if (t.group?.[j] === "OL" && Math.abs(t.pos[j][s * 2 + 1] - y) < 2.4 && Math.abs(t.pos[j][s * 2] - x) < 1.5) tight = true;
      }
      return tight && r < 0.65 ? "stance3" : "stance2";
    }
    case "WR": return "stance2";
    case "RB": case "FB": return wide < 1.6 && off > 3.5 ? "handsknees" : "ready";
    case "LB": return r < 0.7 ? "handsknees" : "ready";
    case "CB": return nearest(t, i, s) < 2.6 ? "press" : "off";
    case "S": return off > 9 ? "deep" : off > 5 ? (r < 0.5 ? "off" : "handsknees") : "handsknees";
    case "K": return "athletic";
    case "P": return "ready";
  }
  return line ? "stance3" : "ready";
}

export function plan(t: Track, i: number, seed: number, stretch = SIN): Plan {
  const p = t.pos[i], frames = p.length / 2, last = frames - 1;
  const group = t.group?.[i] ?? "";
  const vel = (f: number): [number, number] => {
    const a = Math.max(0, f - 2), b = Math.min(last, f + 2);
    const dt = Math.max(1, b - a) / t.rate;
    return [(p[b * 2] - p[a * 2]) / dt, (p[b * 2 + 1] - p[a * 2 + 1]) / dt];
  };
  const toward = (t.team[i] === 1 ? -t.dir : t.dir) > 0 ? 0 : Math.PI;
  // Facing: where the track says to look, else where he is going, turned at a man's pace.
  const heading = new Float32Array(frames);
  let h = t.team[i] === 2 ? Math.PI / 2 : toward;
  const want = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const [vx, vy] = vel(f);
    const sp = Math.hypot(vx, vy);
    const fc = t.face[i][f];
    if (fc >= 0) want[f] = headingOf(Math.cos(fc * Math.PI / 4), Math.sin(fc * Math.PI / 4), stretch);
    else if (sp > 0.9) want[f] = headingOf(vx, vy, stretch);
    else want[f] = f ? want[f - 1] : h;
  }
  for (let f = 0; f < frames; f++) {
    const d = wrap(want[f] - h);
    const turn = t.act[i][f] === ACT.fall ? 0.12 : 0.5;
    h += Math.max(-turn, Math.min(turn, d * 0.6));
    heading[f] = h;
  }
  // The move each frame.
  const segs: Seg[] = [];
  const at = new Int16Array(frames);
  let started = false;
  const line = t.body[i] === "line";
  const dead = deadAt(t);
  for (let f = 0; f < frames; f++) {
    const [vx, vy] = vel(f);
    const sp = Math.hypot(vx, vy);
    if (sp > 0.6 && f >= (t.snapAt ?? 0)) started = true;
    const code = t.act[i][f];
    let clip = "idle", stride = 0, back = false, rate = 1;
    const has = t.holder[f] === i;
    if (code === ACT.fall) {
      // The man with the ball is brought down; the man who got to him makes the tackle.
      let carried = false;
      for (let g = Math.max(0, f - 6); g <= Math.min(last, f + 2); g++) if (t.holder[g] === i) carried = true;
      const prev = segs.at(-1);
      // Some carriers are taken down from the side and some tacklers go in low, each man his own way.
      clip = prev && DOWN.has(prev.clip) ? (f - prev.from > 16 && prev.clip !== "tackledside" ? "prone" : prev.clip)
        : carried ? (hash(seed + i, 23) < 0.4 ? "tackledside" : "tackled") : sp > 3 ? (hash(seed + i, 29) < 0.35 ? "tacklelow" : "tackle") : "dive";
    } else if (code === ACT.huddle) clip = t.team[i] === 2 ? "hips" : t.team[i] === 1 ? "hips" : "ready";
    else if (code === ACT.throw) {
      // The long ball gets a full wind-up and follow-through, a short one a quick flick.
      const prev = segs.at(-1);
      if (prev && THROWS.has(prev.clip)) clip = prev.clip;
      else {
        let g = f;
        while (g < last && t.holder[g] === i) g++;
        g = Math.min(last, g + 2);
        while (g < last && t.holder[g] < 0 && t.ball[g * 3 + 2] > 0.3) g++;
        const d = Math.hypot(t.ball[g * 3] - t.ball[f * 3], t.ball[g * 3 + 1] - t.ball[f * 3 + 1]);
        clip = d > 30 ? "throwdeep" : d < 9 ? "throwquick" : "throw";
      }
    }
    else if (code === ACT.kick) clip = group === "P" ? "punt" : "kick";
    else if (code === ACT.catch) clip = t.ball[f * 3 + 2] > 2.2 ? "highpoint" : "catch";
    else if (code === ACT.cheer) {
      if (t.team[i] === 2) clip = "ref_td";
      else { const r = hash(seed + i, 5); clip = has && r < 0.3 ? "spike" : r < 0.45 ? "leap" : r < 0.6 ? "dance" : r < 0.72 ? "flex" : r < 0.84 ? "point" : "cheer"; }
    } else if (code === ACT.kneel) clip = group === "QB" ? "kneel" : "hold";
    else if (code === ACT.snap) clip = "snap";
    else if (code === ACT.longsnap) clip = "longsnap";
    else if (code === ACT.handoff) clip = "handoff";
    else if (code === ACT.take) clip = "take";
    else if (code === ACT.incomplete) clip = "ref_incomplete";
    else if (code === ACT.first) clip = "ref_first";
    else if (code === ACT.toss) clip = "ref_flag";
    else if (code === ACT.set && sp <= 1.2) clip = line ? "stance3" : "ready";
    else if (code === ACT.block && sp <= 3.5) {
      const rel = Math.abs(wrap(headingOf(vx, vy, stretch) - heading[f]));
      clip = sp > 0.8 && rel > 2 && t.team[i] === 0 ? "passset" : t.team[i] === 1 && line ? (hash(seed + i, 31) < 0.35 ? "bullrush" : "rush") : "block";
    } else if (started && has && group === "QB" && sp < 1.6 && f < dead && code === ACT.auto) {
      // In the pocket: bouncing on his toes, ball up, eyes going through his reads (small drifts stay in it).
      clip = "pocket";
    } else if (sp > 0.6) {
      const rel = wrap(headingOf(vx, vy, stretch) - heading[f]);
      if (Math.abs(rel) > 2.1 && sp < 6.5) { clip = "backpedal"; stride = STRIDE.backpedal; }
      else if (Math.abs(rel) > 0.9 && sp < 5) { clip = "shuffle"; stride = STRIDE.shuffle; back = rel < 0; }
      else {
        clip = sp < 2 ? "walk" : sp < 4.6 ? "jog" : sp < 7.3 ? "run" : "sprint";
        // Live ball: nobody strolls. A slow drift is a stance on the move, a little quicker a shuffle.
        if (clip === "walk" && started && f < dead && t.team[i] !== 2 && !has) {
          if (sp < 1.2) clip = t.team[i] === 1 && !line ? "zone" : "athletic";
          else { clip = "shuffle"; back = rel < 0; }
        }
        if (has && t.team[i] !== 2 && sp >= 2) clip = "carry";
        // A big man on the move runs like one: shorter strides, more upright, arms out.
        else if (line && t.team[i] !== 2 && sp >= 2) clip = "lumber";
        stride = STRIDE[clip] ?? 0;
      }
      if (clip === "backpedal" && has && group === "QB") { clip = "dropback"; stride = STRIDE.dropback; }
      else if (t.team[i] !== 2 && sp > 3) {
        // How hard he has just changed direction, and how close the nearest man on the other side is.
        const [ux, uy] = vel(Math.max(0, f - 5));
        const turned = Math.hypot(ux, uy) > 2 ? Math.abs(wrap(Math.atan2(vy, vx) - Math.atan2(uy, ux))) : 0;
        if (has) {
          const near = nearest(t, i, f);
          const r = hash(seed + i, 41 + (f >> 4));
          if (turned > 0.55 && r < 0.75) clip = "juke";
          else if (near < 1.4) clip = r < 0.45 ? "stiffarm" : r < 0.6 ? "spin" : "carry2";
          else if (near < 3.5) clip = "carry2";
          stride = STRIDE[clip] ?? 0;
        } else if (t.team[i] === 0 && (group === "WR" || group === "TE" || group === "RB") && turned > 0.7) clip = "cut";
      }
      // A tackler closing on the ball carrier breaks down in front of him.
      const carrier = t.holder[f];
      if (t.team[i] !== 2 && carrier >= 0 && t.team[carrier] !== t.team[i] && t.team[carrier] !== 2 && sp < 5 && !has) {
        const d = Math.hypot(t.pos[carrier][f * 2] - p[f * 2], t.pos[carrier][f * 2 + 1] - p[f * 2 + 1]);
        // Once broken down he stays in it a little longer, so he doesn't flicker in and out of it.
        const was = segs.at(-1)?.clip === "breakdown";
        if (d > 0.9 && (d < 3.5 || (was && d < 4.5))) { clip = "breakdown"; stride = 0; }
      }
    } else if (!started) {
      // Before the snap, everyone in his stance.
      clip = setStance(t, i, seed, group, line);
    } else if (f < dead && t.team[i] !== 2) {
      // Still in the play but not moving: an athletic stance, never standing straight up. Defenders off the line
      // sit low and bounce, reading the quarterback; everyone else stays on the balls of his feet.
      clip = t.team[i] === 1 && !line ? "zone" : "athletic";
    } else clip = f > dead + t.rate * 0.6 && hash(seed + i, 9) < 0.4 ? "hips" : "idle";
    // A defender at the ball while it is in the air gets a hand up to it.
    if (code === ACT.auto && t.team[i] === 1 && t.holder[f] < 0 && t.ball[f * 3 + 2] > 1.2 && f > 0 && t.ball[f * 3 + 2] < t.ball[(f - 1) * 3 + 2]
      && Math.hypot(t.ball[f * 3] - p[f * 2], t.ball[f * 3 + 1] - p[f * 2 + 1]) < 1.6) {
      // Only when the ball isn't caught by the offense right there.
      let caught = false;
      for (let g = f; g <= Math.min(last, f + 5); g++) if (t.holder[g] >= 0 && t.team[t.holder[g]] === 0) caught = true;
      if (!caught) clip = "swat";
    }
    // Between a stance and a shuffle he settles for a few frames before changing again, so slow drifts don't flicker.
    const SETTLE = new Set(["athletic", "zone", "shuffle", "pocket"]);
    const before = segs.at(-1);
    if (before && before.clip !== clip && SETTLE.has(before.clip) && SETTLE.has(clip) && f - before.from < 8) { clip = before.clip; stride = before.stride; back = before.back; }
    // A carrier comes out of a fall only by getting up.
    const prev = segs.at(-1);
    if (prev && HOLD[prev.clip] && code !== ACT.fall && f - prev.from < HOLD[prev.clip] * t.rate / 30) clip = prev.clip;
    if (prev && DOWN.has(prev.clip) && code !== ACT.fall) clip = "getup";
    if (prev && prev.clip === "getup" && f - prev.from < 18) clip = "getup";
    if (!prev || prev.clip !== clip || prev.back !== back) {
      segs.push({ from: f, clip, stride, back, start: f / t.rate, rate, loop: LOOPS.has(clip) });
    }
    at[f] = segs.length - 1;
  }
  return { segs, at, heading };
}

// ---- Looks ----

const hex = (c: string) => new THREE.Color(c);
const light = (c: string) => { const x = new THREE.Color(c); return x.r * 0.3 + x.g * 0.59 + x.b * 0.11 > 0.55; };
const SKIN = ["#8d5524", "#c68642", "#e0ac69", "#f1c27d", "#5a3825"];
/** Officials' hair: dark, brown, and the grey of men who have worked a few seasons. */
const REF_HAIR = ["#1b1512", "#2a1f18", "#3b2a1d", "#6b6660", "#8d8a85"];

interface Kit { [mat: string]: THREE.Material }

const ROUGH: Record<string, number> = { helmet: 0.28, mask: 0.4, stripe: 0.3, shoe: 0.5 };

function std(color: string, name: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: hex(color), roughness: ROUGH[name] ?? 0.78, metalness: name === "helmet" ? 0.15 : 0 });
}

/** A club's uniform: the home team in its color, the visitors in white; the helmet is the same either way. */
function teamKit(colors: [string, string], home: boolean): Kit {
  const [c0, c1] = colors;
  const shell = c1;
  const jersey = home ? c0 : "#f4f4f4";
  const pants = home ? (light(c1) ? c1 : "#e9e9e6") : light(c1) ? c1 : c0;
  const kit: Kit = {};
  const set = (name: string, color: string) => { kit[name] = std(color, name); };
  set("jersey", jersey); set("pants", pants); set("socks", home ? c0 : c1 === "#ffffff" ? c0 : c1);
  set("sleeve", home ? (light(c0) ? "#1d1f22" : c0) : "#f4f4f4"); set("glove", light(c1) ? c1 : "#ececec");
  set("shoe", home ? "#16181b" : "#f2f2f2"); set("helmet", shell); set("stripe", light(shell) ? c0 : "#f4f4f4");
  set("mask", light(shell) ? c0 : "#9aa0a6"); set("face", "#14110f"); set("neck", "#1e1c1b");
  for (const hide of ["cap", "head", "visor", "novisor"]) { kit[hide] = std("#000", hide); kit[hide].visible = false; }
  return kit;
}

/**
 * The broadcast model's face under an official's cap (helmets hide every player's): short hair round the back and
 * sides, brows, eyes and a mouth painted over the skin by where each point sits on the head at rest (metres; x
 * forward, y up, z to the side; the eyes sit about 1.745 m up, 3 cm either side of the middle).
 */
function officialHead(skin: string, hair: string, player = false, eyeBlack = false): THREE.MeshStandardMaterial {
  const m = std(skin, "head");
  m.roughness = 0.62;
  const hairColor = hex(hair);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.hairColor = { value: hairColor };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;\nuniform vec3 hairColor;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        // The model's head is drawn at ${HEAD_SCALE} of MakeHuman's size about the top of the neck; the marks below
        // are measured on MakeHuman's own head, so the point is taken back there first.
        vec3 r = ${HEAD_JOINT} + (vRest - ${HEAD_JOINT}) / ${HEAD_SCALE.toFixed(3)};
        float x = r.x, y = r.y, z = abs(r.z);
        float front = step(0.14, x);
        float hairMask = max(step(1.795, y), max(step(x, 0.03) * step(1.69, y), step(x, 0.1) * step(1.765, y) * step(0.07, z)));
        float brow = front * step(1.758, y) * step(y, 1.768) * step(0.013, z) * step(z, 0.05);
        float e = length(vec2((y - 1.745) / 0.0065, (z - 0.032) / 0.0115));
        float eye = front * step(e, 1.0);
        float pupil = front * step(length(vec2(y - 1.745, z - 0.032)), 0.0042);
        float mouth = step(0.155, x) * step(1.663, y) * step(y, 1.67) * step(z, 0.02);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.42, 0.4), mouth);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.84, 0.8), eye);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.06, 0.05), pupil);
        ${player ? "hairMask = 0.0;" : ""}
        ${eyeBlack ? "float stripe = front * step(1.712, y) * step(y, 1.73) * step(0.016, z) * step(z, 0.05); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), stripe);" : ""}
        diffuseColor.rgb = mix(diffuseColor.rgb, hairColor, max(hairMask, brow));`);
  };
  m.customProgramCacheKey = () => `face-${player}-${eyeBlack}`;
  return m;
}

/** The broadcast head is MakeHuman's at this size, scaled about the top of the neck (pipeline/anim/player_hd.py HEAD), in glTF axes. */
const HEAD_SCALE = 0.88;
const HEAD_JOINT = "vec3(0.0507, 1.7097, 0.0)";

/** Officials: black and white stripes, black trousers, a cap (white for the referee) and no helmet. */
function officialKit(chief: boolean, skin: string, hd = false, hair = "#2a1f18"): Kit {
  const stripes = std("#ffffff", "jersey");
  stripes.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat a = atan(vRest.z, vRest.x) * 7.0 / 3.14159;\ndiffuseColor.rgb *= mix(0.06, 1.0, step(0.5, fract(a)));");
  };
  const kit: Kit = { jersey: stripes, sleeve: stripes, pants: std("#121314", "pants"), socks: std("#121314", "socks"), shoe: std("#0d0d0d", "shoe"),
    glove: std(skin, "glove"), head: hd ? officialHead(skin, hair) : std(skin, "head"), neck: std(skin, "neck"), cap: std(chief ? "#f6f6f6" : "#141414", "cap"),
    arm: std(skin, "arm"), collar: std("#141414", "collar") };
  for (const hide of ["helmet", "stripe", "mask", "face", "num", "visor", "novisor", "liner", "trim", "cage", "strap", "towel"]) { kit[hide] = std("#000", hide); kit[hide].visible = false; }
  return kit;
}

/**
 * The broadcast uniform: the classic kit's colors on cloth and a lacquered helmet, a stripe down each leg of the
 * pants, a dark neck roll, and a tinted visor for the men who wear one. Positions in the shaders are the model's
 * rest pose in metres (glTF axes: y up, x forward, z to the right).
 */
function hdKit(colors: [string, string], home: boolean): Kit {
  const kit = teamKit(colors, home);
  const [c0, c1] = colors;
  const pantsColor = (kit.pants as THREE.MeshStandardMaterial).color.clone();
  const trim = new THREE.Color(home ? (light(c1) ? c0 : c1) : c0);
  if (trim.equals(pantsColor)) trim.set(light(c0) ? "#1a1a1a" : "#f4f4f4");
  const jerseyColor = (kit.jersey as THREE.MeshStandardMaterial).color.clone();
  // The second color of a two-tone stripe: the jersey's, unless that would vanish against the cloth or the trim.
  const inner = jerseyColor.equals(pantsColor) || jerseyColor.equals(trim) ? new THREE.Color(light(c0) ? "#1a1a1a" : "#f4f4f4") : jerseyColor;
  // A stripe down the outside of each leg: the trim color with a thin line of the jersey's down its middle.
  kit.pants = trimmed(pantsColor, 0.72, "hd-pants", trim, inner,
    "float d = abs(vRest.x + 0.006); float o = step(d, 0.019) * step(0.135, abs(vRest.z)); float i = step(d, 0.006) * o;");
  // Sleeves: two bands just above the hem, the classic look of the era.
  const sleeveColor = (kit.sleeve as THREE.MeshStandardMaterial).color.clone();
  const band = sleeveColor.equals(trim) ? inner : trim;
  kit.sleeve = trimmed(sleeveColor, 0.68, "hd-sleeve", band, band,
    "float y = vRest.y; float o = step(1.0, y) * step(y, 1.022) + step(1.036, y) * step(y, 1.048); float i = 0.0;");
  // Socks: two stripes round the top, under the pants' hem.
  const sockColor = (kit.socks as THREE.MeshStandardMaterial).color.clone();
  const sockBand = sockColor.equals(trim) ? inner : trim;
  kit.socks = trimmed(sockColor, 0.8, "hd-socks", sockBand, sockBand,
    "float y = vRest.y; float o = step(0.405, y) * step(y, 0.43) + step(0.445, y) * step(y, 0.462); float i = 0.0;");
  const shell = (kit.helmet as THREE.MeshStandardMaterial).color.clone();
  kit.helmet = new THREE.MeshPhysicalMaterial({ color: shell, roughness: 0.32, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.12 });
  kit.stripe = new THREE.MeshPhysicalMaterial({ color: (kit.stripe as THREE.MeshStandardMaterial).color.clone(), roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });
  kit.mask = new THREE.MeshStandardMaterial({ color: (kit.mask as THREE.MeshStandardMaterial).color.clone(), roughness: 0.35, metalness: 0.35 });
  // The jersey: mesh-like cloth (its collar is a piece of its own), with two bands in the trim color round each
  // sleeve just above the hem (the sleeve is the cloth within a hand of the arm's line, which hangs straight down
  // at rest; the hem is at 1.40 m).
  kit.jersey = trimmed(jerseyColor, 0.66, "hd-jersey", trim.equals(jerseyColor) ? inner : trim, inner,
    "float r = length(vec2(vRest.x - 0.019, abs(vRest.z) - 0.198)); float y = vRest.y;" +
    " float o = step(r, 0.095) * (step(1.41, y) * step(y, 1.428) + step(1.44, y) * step(y, 1.452)); float i = 0.0;");
  kit.neck = std("#1e1c1b", "neck");
  kit.visor = new THREE.MeshPhysicalMaterial({ color: "#0a0c10", roughness: 0.06, metalness: 0.6, clearcoat: 1 });
  kit.novisor = std("#000", "visor");
  kit.novisor.visible = false;
  // The jersey's collar in the trim color; the helmet's liner and rubber edge, the cage (a lineman's mask, in the
  // mask's color), the chin strap and the towel.
  kit.collar = std(`#${(trim.equals(jerseyColor) ? inner : trim).getHexString()}`, "collar");
  kit.liner = std("#141313", "liner");
  kit.trim = std("#0b0b0b", "trim");
  kit.trim.side = THREE.DoubleSide;
  kit.cage = kit.mask;
  kit.strap = std(light(`#${shell.getHexString()}`) ? "#d9d9d9" : "#f2f2f2", "strap");
  kit.towel = std("#f4f4f2", "towel");
  kit.towel.side = THREE.DoubleSide;
  // Compression sleeves for the men who wear them: dark at home unless the jersey is dark, white on the road.
  kit.armSleeve = std(home ? (light(c0) ? "#1d1f22" : c0) : "#f2f2f2", "arm");
  return kit;
}

/** Skin tones of the players, darkest first, weighted toward the league's makeup. */
const PLAYER_SKIN: [string, number][] = [["#3b2416", 0.12], ["#4f2f1c", 0.16], ["#6a3f24", 0.16], ["#8a5530", 0.14], ["#a66b3e", 0.1], ["#c68c5c", 0.1], ["#e0b089", 0.12], ["#f0c9a5", 0.1]];
const pickSkin = (r: number) => { for (const [c, w] of PLAYER_SKIN) { if ((r -= w) < 0) return c; } return PLAYER_SKIN[0][0]; };

/**
 * Cloth with trim: `rule` (GLSL over the rest position `vRest`) sets `o` where the trim color shows and `i`
 * where the inner color shows over it.
 */
function trimmed(color: THREE.Color, roughness: number, key: string, trim: THREE.Color, inner: THREE.Color, rule: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTrim = { value: trim };
    shader.uniforms.uInner = { value: inner };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;\nuniform vec3 uTrim;\nuniform vec3 uInner;")
      .replace("#include <color_fragment>", `#include <color_fragment>\n${rule}\ndiffuseColor.rgb = mix(mix(diffuseColor.rgb, uTrim, clamp(o, 0.0, 1.0)), uInner, clamp(i, 0.0, 1.0));`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
const surname = (full: string) => {
  const parts = full.trim().split(/\s+/);
  while (parts.length > 1 && SUFFIX.test(parts[parts.length - 1])) parts.pop();
  return parts[parts.length - 1].toUpperCase();
};

/**
 * The jersey numbers: one texture with the name in a strip across the top and the number below. The back patch
 * shows both; the chest and shoulder patches show the number only. The model's patches use glTF's texture
 * layout (v down from the top), so the canvas is not flipped.
 */
function numberMaterial(n: number | null, fill: string, edge: string, name: string, decals = false): THREE.Material {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 220;
  const g = c.getContext("2d")!;
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  if (n !== null) {
    g.font = "800 150px 'Arial Narrow', Arial, sans-serif";
    g.lineWidth = 16; g.strokeStyle = edge;
    g.strokeText(String(n), 128, 142);
    g.fillStyle = fill; g.fillText(String(n), 128, 142);
  }
  if (name) {
    g.font = "800 44px 'Arial Narrow', Arial, sans-serif";
    const w = g.measureText(name).width, k = Math.min(1, 236 / w);
    g.save(); g.translate(128, 28); g.scale(k, 1);
    g.lineWidth = 6; g.strokeStyle = edge; g.strokeText(name, 0, 0);
    g.fillStyle = fill; g.fillText(name, 0, 0);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.flipY = false;
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.35, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, visible: n !== null });
  // The broadcast model's decals carry their own texture coordinates (the name strip only on the back); the classic
  // model's patches all span the whole texture, so the front ones are moved onto the number here.
  if (decals) { m.depthWrite = false; return m; }
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vBack;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBack = step(position.x, -0.12);");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vBack;")
      .replace("#include <map_fragment>", `vec2 nuv = mix(vec2(vMapUv.x, ${(52 / 220).toFixed(4)} + vMapUv.y * ${(168 / 220).toFixed(4)}), vMapUv, vBack);
        vec4 sampledDiffuseColor = texture2D(map, nuv);
        diffuseColor *= sampledDiffuseColor;`);
  };
  m.customProgramCacheKey = () => "jersey-num";
  return m;
}

// ---- The players on any stage ----

/** How a stage measures the field: where a spot (yards from the away goal line, yards across) stands, a metre of the model, a yard up, and how much the ground is stretched toward the camera. */
export interface World {
  at: (x: number, y: number) => [number, number];
  fig: number;
  up: number;
  stretch: number;
  /** The ball drawn this much larger than life. */
  ballSize: number;
  /** The broadcast player: dress each man for the close-up (visor or not, undershirt, stripes). */
  hd?: boolean;
}

interface Figure {
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  hand: THREE.Object3D;
  head: THREE.Object3D;
  plan: Plan;
  num: THREE.Material | null;
}

/** Every man in a play and the ball, posed for any moment of it on a scene that some stage owns. */
export class Squad {
  private figs: Figure[] = [];
  readonly ball: THREE.Object3D;
  private track: Track | null = null;
  private kits = new Map<string, Kit>();
  private spinAt = 0;

  constructor(private scene: THREE.Scene, private model: Model3D, private world: World) {
    this.ball = model.ball.clone();
    this.ball.scale.setScalar(world.fig * world.ballSize);
    this.ball.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        const name = (m.material as THREE.Material).name;
        m.material = std(name === "lace" ? "#f4f1ea" : "#6b3412", "ball");
      }
    });
    scene.add(this.ball);
  }

  private kit(key: string, make: () => Kit): Kit {
    let k = this.kits.get(key);
    if (!k) { k = make(); this.kits.set(key, k); }
    return k;
  }

  /** One man's own material (his face, his bare arms), shared by everyone who looks the same. */
  private mat(key: string, make: () => THREE.Material): THREE.Material {
    return this.kit(`own|${key}`, () => ({ m: make() })).m;
  }

  get playing(): Track | null { return this.track; }

  /** Puts a play's players on the stage, dressed for their clubs. */
  setTrack(track: Track, teams: [string, string], offenseHome: boolean, seed: number): void {
    this.track = track;
    for (const f of this.figs) { this.scene.remove(f.root); f.mixer.stopAllAction(); (f.num as THREE.MeshStandardMaterial | null)?.map?.dispose(); f.num?.dispose(); }
    this.figs = [];
    const W = this.world;
    const colors = (team: string): [string, string] => TEAM_COLORS[team] ?? ["#2b3a4a", "#9aa5b1"];
    track.pos.forEach((_, i) => {
      const team = track.team[i];
      const home = team === 0 ? offenseHome : !offenseHome;
      const club = team === 2 ? "" : teams[team as 0 | 1];
      const slot = track.slot[i];
      // Officials keep the same faces from play to play (counted from the end of the track, where they stand).
      const crew = track.pos.length - 1 - i;
      const skin = SKIN[Math.floor((team === 2 ? hash(crew, 41) : hash(seed, i)) * SKIN.length)];
      const hair = REF_HAIR[Math.floor(hash(crew, 43) * REF_HAIR.length)];
      const kit = team === 2
        ? this.kit(`ref|${crew === 0}|${skin}|${hair}|${W.hd ? 1 : 0}`, () => officialKit(crew === 0, skin, W.hd, hair))
        : this.kit(`${club}|${home}|${W.hd ? 1 : 0}`, () => (W.hd ? hdKit : teamKit)(colors(club), home));
      const model = SkeletonUtils.clone(this.model.scene);
      let num: THREE.Material | null = null;
      if (team !== 2) {
        const cl = colors(club);
        const fill = home ? (light(cl[0]) ? "#1a1a1a" : "#ffffff") : cl[0];
        const edge = home ? cl[1] : light(cl[1]) ? cl[0] : cl[1];
        const who = slot?.id ? PLAYER_BY_ID[slot.id] : undefined;
        num = numberMaterial(slot?.number ?? null, fill, edge, W.hd && who?.name ? surname(who.name) : "", W.hd);
      }
      // The same man looks the same from play to play: what he wears is hashed from his number and id.
      const me = (slot?.number ?? i) * 7 + (slot?.id ? slot.id.length * 131 + slot.id.charCodeAt(slot.id.length - 1) : 0);
      // About a third of players wear a tinted visor; the rest show the dark of the helmet's face opening.
      const visor = team !== 2 && hash(slot?.number ?? i, 31 + (slot?.id ? slot.id.length : 0)) < 0.35;
      const group = track.group?.[i] ?? "";
      const big = track.body[i] === "line" || group === "OL" || group === "IDL";
      // Linemen wear a cage, everyone else two bars; a towel at the waist for some of the skill players.
      const cage = big || (group === "EDGE" || group === "LB" || group === "TE" || group === "FB") && hash(me, 61) < 0.45;
      const towel = !big && team !== 2 && hash(me, 67) < 0.35;
      let own: Record<string, THREE.Material> = {};
      if (W.hd && team !== 2) {
        // Each man's own skin on his face, neck and bare arms; some wear compression sleeves, some eye black.
        const tone = pickSkin(hash(me, 71));
        const sleeves = hash(me, 73) < (big ? 0.25 : 0.4);
        const eb = hash(me, 79) < 0.3;
        own = {
          head: this.mat(`face|${tone}|${eb}`, () => officialHead(tone, "#000", true, eb)),
          neck: this.mat(`neck|${tone}`, () => std(tone, "neck")),
          arm: sleeves ? kit.armSleeve : this.mat(`arm|${tone}`, () => { const m = std(tone, "arm"); m.roughness = 0.6; return m; }),
        };
      }
      const hidden = this.mat("hidden", () => { const m = std("#000", "hidden"); m.visible = false; return m; });
      model.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = !!W.hd;
        m.frustumCulled = false;
        const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((x) =>
          x.name === "num" ? num ?? kit.num : x.name === "visor" ? (visor ? kit.visor : kit.novisor) ?? x
            : x.name === "mask" && team !== 2 ? (cage ? hidden : kit.mask) : x.name === "cage" && team !== 2 ? (cage ? kit.cage : hidden)
            : x.name === "towel" && team !== 2 ? (towel ? kit.towel : hidden) : own[x.name] ?? kit[x.name] ?? x);
        m.material = mats.length === 1 ? mats[0] : mats;
        // The broadcast body carries shading baked into its vertices (the creases under the pads, between the legs,
        // inside the helmet): every surface on it is darkened by it.
        if (W.hd && m.geometry.getAttribute("color")) for (const x of mats) if (!x.vertexColors) { x.vertexColors = true; x.needsUpdate = true; }
      });
      // A build from the man's real height and weight; linemen without a name are drawn big. The broadcast body
      // carries a lineman's and a receiver's build as shape keys, mixed by his body mass index (the mesh is a
      // linebacker's or a back's, about 30.5; a 315 lb tackle at 6 ft 5 in is about 37 and takes the heavy key
      // past full, a 200 lb receiver at 6 ft 1 in about 26 and the lean one); the classic one is stretched
      // sideways instead.
      const p = slot?.id ? PLAYER_BY_ID[slot.id] : undefined;
      const tall = p?.heightIn ? p.heightIn / 74 : 1;
      const bmi = p?.heightIn && p?.weightLb ? (703 * p.weightLb) / (p.heightIn * p.heightIn) : big ? 37 : team === 2 ? 27 : 29;
      if (W.hd) {
        const heavy = Math.max(0, Math.min(2, (bmi - 30.5) / 4)), lean = Math.max(0, Math.min(1.5, (30.5 - bmi) / 3));
        model.traverse((o) => {
          const m = o as THREE.SkinnedMesh;
          if (!m.morphTargetInfluences || !m.morphTargetDictionary) return;
          const d = m.morphTargetDictionary;
          if (d.heavy !== undefined) m.morphTargetInfluences[d.heavy] = heavy;
          if (d.lean !== undefined) m.morphTargetInfluences[d.lean] = lean;
        });
        model.scale.setScalar(W.fig * tall);
      } else {
        const wide = p?.weightLb ? Math.max(0.86, Math.min(1.32, Math.sqrt(p.weightLb / (225 * tall)))) : track.body[i] === "line" ? 1.22 : 1;
        model.scale.set(W.fig * tall * (0.75 + wide * 0.25), W.fig * tall, W.fig * tall * wide);
      }
      const root = new THREE.Group();
      root.add(model);
      this.scene.add(root);
      const mixer = new THREE.AnimationMixer(model);
      this.figs.push({
        root, model, mixer, actions: new Map(), num, plan: plan(track, i, seed, W.stretch),
        // three.js drops the dot from glTF node names ("hand.R" loads as "handR").
        hand: model.getObjectByName("handR") ?? model, head: model.getObjectByName("head") ?? model,
      });
    });
  }

  private action(fig: Figure, name: string): THREE.AnimationAction | null {
    let a = fig.actions.get(name);
    if (!a) {
      const clip = this.model.clips.get(name);
      if (!clip) return null;
      a = fig.mixer.clipAction(clip);
      a.play();
      a.enabled = false;
      fig.actions.set(name, a);
    }
    return a;
  }

  private clipTime(seg: Seg, s: number, dist: number): number {
    const clip = this.model.clips.get(seg.clip);
    if (!clip) return 0;
    const dur = clip.duration;
    if (seg.stride) {
      const k = ((dist / seg.stride) % 1 + 1) % 1;
      return (seg.back ? 1 - k : k) * dur * 0.999;
    }
    const el = Math.max(0, s - seg.start) * seg.rate;
    return seg.loop ? el % dur : Math.min(dur - 1e-3, el);
  }

  /** Every man and the ball as they are at second `s` of the play. */
  pose(s: number): void {
    const t = this.track;
    if (!t) return;
    const W = this.world;
    const last = t.pos[0].length / 2 - 1;
    const fs = Math.max(0, Math.min(last, s * t.rate));
    const f = Math.min(last, Math.floor(fs)), g = Math.min(last, f + 1), kf = fs - f;
    this.figs.forEach((fig, i) => {
      const p = t.pos[i];
      const x = p[f * 2] + (p[g * 2] - p[f * 2]) * kf, y = p[f * 2 + 1] + (p[g * 2 + 1] - p[f * 2 + 1]) * kf;
      const [X, Z] = W.at(x, y);
      fig.root.position.set(X, 0, Z);
      const h0 = fig.plan.heading[f], h1 = fig.plan.heading[g];
      fig.root.rotation.y = h0 + wrap(h1 - h0) * kf;
      const dist = t.dist[i][f] + (t.dist[i][g] - t.dist[i][f]) * kf;
      const idx = fig.plan.at[f];
      const seg = fig.plan.segs[idx], prev = idx > 0 ? fig.plan.segs[idx - 1] : null;
      // A new move blends in over a moment from the one before.
      const w = prev ? Math.min(1, (s - seg.start) / 0.16) : 1;
      for (const a of fig.actions.values()) a.enabled = false;
      const cur = this.action(fig, seg.clip);
      if (cur) { cur.enabled = true; cur.setEffectiveWeight(w); cur.time = this.clipTime(seg, s, dist); }
      if (prev && w < 1 && prev.clip !== seg.clip) {
        const pa = this.action(fig, prev.clip);
        if (pa) { pa.enabled = true; pa.setEffectiveWeight(1 - w); pa.time = this.clipTime(prev, s, dist); }
      }
      fig.mixer.update(0);
    });
    this.scene.updateMatrixWorld();

    // The ball: in a hand when someone has it, otherwise where the track puts it, spiraling or tumbling.
    const b = t.ball;
    const bx = b[f * 3] + (b[g * 3] - b[f * 3]) * kf, by = b[f * 3 + 1] + (b[g * 3 + 1] - b[f * 3 + 1]) * kf, bh = b[f * 3 + 2] + (b[g * 3 + 2] - b[f * 3 + 2]) * kf;
    const who = t.holder[f];
    const r = W.fig * 0.09 * W.ballSize / 1.6;
    if (who >= 0 && this.figs[who]) {
      const hand = this.figs[who].hand;
      hand.getWorldPosition(this.ball.position);
      hand.getWorldQuaternion(this.ball.quaternion);
      this.ball.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
      this.ball.translateY(-W.fig * 0.04);
    } else {
      const [X, Z] = W.at(bx, by);
      this.ball.position.set(X, Math.max(r, bh * W.up + r), Z);
      const a = Math.max(0, f - 1), c = Math.min(last, f + 1);
      const [ax, az] = W.at(b[a * 3], b[a * 3 + 1]), [cx, cz] = W.at(b[c * 3], b[c * 3 + 1]);
      const dx = cx - ax, dz = cz - az, dy = (b[c * 3 + 2] - b[a * 3 + 2]) * W.up;
      const moving = Math.hypot(dx, dz, dy) > W.up * 0.05;
      if (moving) {
        const dir = new THREE.Vector3(dx, dy, dz).normalize();
        this.ball.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        const tumble = t.tumble && f >= t.tumble[0] && f <= t.tumble[1];
        // A spiral turns about the ball's length; a kick tumbles end over end.
        this.ball.rotateOnAxis(tumble ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), s * (tumble ? 11 : 26));
        this.spinAt = s;
      } else if (bh < 0.2) {
        // At rest it lies on its side.
        this.ball.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4 + this.spinAt);
      }
    }
  }

  /** A player's helmet in the scene's own space. */
  head(i: number): THREE.Vector3 | null {
    const fig = this.figs[i];
    return fig ? fig.head.getWorldPosition(new THREE.Vector3()) : null;
  }

  /** Whether a player is on the ground at second s. */
  down(i: number, s: number): boolean {
    const fig = this.figs[i], t = this.track;
    if (!fig || !t) return false;
    const f = Math.min(t.pos[0].length / 2 - 1, Math.max(0, Math.floor(s * t.rate)));
    const c = fig.plan.segs[fig.plan.at[f]].clip;
    return DOWN.has(c);
  }

  dispose(): void {
    for (const f of this.figs) { this.scene.remove(f.root); (f.num as THREE.MeshStandardMaterial | null)?.map?.dispose(); f.num?.dispose(); }
    for (const kit of this.kits.values()) for (const m of Object.values(kit)) m.dispose();
    this.figs = [];
  }
}

// ---- The stage over the field drawing ----

/** One WebGL view of the players and ball, laid over the field drawing. */
export class Stage3D {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(0, 1, 0, -1, -4000, 4000);
  private sun = new THREE.DirectionalLight(0xffffff, 3.1);
  private squad: Squad;

  constructor(canvas: HTMLCanvasElement, model: Model3D) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera.position.set(0, 2000 * SIN, 2000 * COS);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x4c6b3c, 1.15));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);
    // The grass only catches the shadows; the field drawing underneath is the grass.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1400), new THREE.ShadowMaterial({ opacity: 0.3 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(600, 0, MID / SIN);
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.squad = new Squad(this.scene, model, { at: (x, y) => [100 + x * 10, (MID - y * 10) / SIN], fig: FIG, up: UP, stretch: SIN, ballSize: 1.6 });
  }

  /** Puts a play's players on the stage, dressed for their clubs. */
  setTrack(track: Track, teams: [string, string], offenseHome: boolean, seed: number): void {
    this.squad.setTrack(track, teams, offenseHome, seed);
  }

  /** The part of the field drawing on show (left, top, width, height) on a canvas of this many CSS pixels, at second `s` of the play. */
  draw(s: number, [left, top, width, height]: [number, number, number, number], cssW: number, cssH: number, dpr: number): void {
    if (!this.squad.playing) return;
    const r = this.renderer;
    if (r.getPixelRatio() !== dpr) r.setPixelRatio(dpr);
    const size = r.getSize(new THREE.Vector2());
    if (size.x !== cssW || size.y !== cssH) r.setSize(cssW, cssH, false);
    // The same fit the field drawing uses: the stretch on show, whole and centered.
    const k = Math.min(cssW / width, cssH / height);
    const vw = cssW / k, vh = cssH / k;
    const x0 = left - (vw - width) / 2, y0 = top - (vh - height) / 2;
    const cam = this.camera;
    cam.left = x0; cam.right = x0 + vw; cam.top = -y0; cam.bottom = -(y0 + vh);
    cam.updateProjectionMatrix();
    // The sun from the upper left, its shadow box over what is on show.
    const cx = x0 + vw / 2, cz = (y0 + vh / 2) / SIN;
    this.sun.position.set(cx - 260, 600, cz - 260);
    this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera;
    sc.left = -vw * 0.75; sc.right = vw * 0.75; sc.top = 520; sc.bottom = -520; sc.near = 1; sc.far = 2000;
    sc.updateProjectionMatrix();
    this.squad.pose(s);
    r.render(this.scene, cam);
  }

  /** Where a player's helmet is in the field drawing's units, for his number and name. */
  headAt(i: number): [number, number] | null {
    const v = this.squad.head(i);
    return v ? [v.x, v.z * SIN - v.y * COS] : null;
  }

  /** Whether a player is on the ground at second s. */
  down(i: number, s: number): boolean {
    return this.squad.down(i, s);
  }

  dispose(): void {
    this.squad.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
