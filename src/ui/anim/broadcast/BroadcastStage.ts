// The broadcast view: the play seen the way television shows it, from the press
// box on the near sideline, in the home club's own building. The field, the
// stands and the crowd are built once per game; each play's men are the same
// Squad the field view poses, dressed as broadcast players and measured in yards.
// It reads only the finished track, so nothing here touches the game's dice.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { LabConfig, LabVenue } from "../../../lab/types";
import type { Track } from "../book";
import { Squad, type Model3D } from "../Players3D";
import { buildCrowd } from "./crowd";
import { buildField, HALF_W } from "./field";
import { buildSidelines } from "./sideline";
import { buildBowl } from "./stadium";

export interface Setting {
  home: string;
  away: string;
  /** The home club's name for its end zones, and both clubs' colors. */
  homeName: string;
  homeColors: [string, string];
  awayColors: [string, string];
  /** The Lab's model of the building and its design, when the game is at the home club's own stadium. */
  venue: { v: LabVenue; c: LabConfig } | null;
  roof: "open" | "dome" | "retractable";
  turf: boolean;
  night: boolean;
  /** Share of seats filled. */
  fill: number;
}

/** A spot on the field (yards from the away goal line; yards across from the middle, toward the far sideline) in scene yards. */
export const spot = (x: number, y: number): [number, number] => [x - 50, -y];

/** Yards from the near sideline to the main camera, and its height. */
const BACK = 31, HIGH = 17;

export class BroadcastStage {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(20, 16 / 9, 1, 1200);
  private sun: THREE.DirectionalLight;
  private squad: Squad;
  private path: { x: Float32Array; z: Float32Array; fov: Float32Array } | null = null;
  private resting: [number, number] = [0, 0];
  private dir = 1;
  /** The replay camera: low behind the end zone the offense was heading for, looking back up the field at the ball. */
  replay = false;
  /** The lines the broadcast lays on the field: the line of scrimmage in blue, the line to gain in yellow. */
  private los: THREE.Mesh;
  private gain: THREE.Mesh;

  constructor(canvas: HTMLCanvasElement, model: Model3D, set: Setting) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = set.night ? 1.05 : 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    const scene = this.scene;
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = set.night ? 0.2 : 0.45;
    pm.dispose();

    // Sky, haze and light: an afternoon sun, night under the stadium lights, or a roof overhead.
    const indoor = set.roof === "dome";
    const sky = document.createElement("canvas");
    sky.width = 4; sky.height = 256;
    const sg = sky.getContext("2d")!;
    const grad = sg.createLinearGradient(0, 0, 0, 256);
    if (indoor) { grad.addColorStop(0, "#2a2d33"); grad.addColorStop(1, "#4a4e55"); }
    else if (set.night) { grad.addColorStop(0, "#05080f"); grad.addColorStop(0.7, "#121a2b"); grad.addColorStop(1, "#253049"); }
    else { grad.addColorStop(0, "#5b8fcf"); grad.addColorStop(0.65, "#a9c8e6"); grad.addColorStop(1, "#dfe8ee"); }
    sg.fillStyle = grad; sg.fillRect(0, 0, 4, 256);
    const bg = new THREE.CanvasTexture(sky);
    bg.colorSpace = THREE.SRGBColorSpace;
    scene.background = bg;
    scene.fog = new THREE.Fog(indoor ? 0x3b3f46 : set.night ? 0x1a2236 : 0xcfdde8, 220, 700);

    // The sky's share of the light is kept low enough that the sun (or the light banks) casts a real shadow; at
    // night the stands fall away into the dark and the field shines under the lights.
    scene.add(new THREE.HemisphereLight(indoor ? 0xf4f1ea : set.night ? 0x9fb4ff : 0xdfeaff, 0x3c4a2e, indoor ? 1.2 : set.night ? 0.4 : 0.8));
    this.sun = new THREE.DirectionalLight(set.night || indoor ? 0xf3f6ff : 0xfff1dc, indoor ? 2.4 : set.night ? 3.0 : 3.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.sun.shadow.intensity = 0.85;
    scene.add(this.sun, this.sun.target);
    if (set.night || indoor) {
      // A second bank of lights from across the field, softer, so nothing goes black on the far side.
      const fill = new THREE.DirectionalLight(0xe8eeff, indoor ? 1.0 : 1.1);
      fill.position.set(-40, 90, -120);
      scene.add(fill);
    }

    const field = buildField({ name: set.homeName, abbr: set.home, colors: set.homeColors }, set.turf, r.capabilities.getMaxAnisotropy());
    scene.add(field.group);
    if (set.venue) {
      try {
        const bowl = buildBowl(set.venue.v, set.venue.c, set.homeName, set.homeColors);
        // Under the lights the stands sit in shadow beside the bright field.
        if (set.night && !indoor) bowl.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; m?.color?.multiplyScalar(0.6); });
        if (bowl.roof && !indoor) bowl.roof.visible = set.roof === "retractable" ? false : bowl.roof.visible;
        scene.add(bowl.group);
        const crowd = buildCrowd(bowl, set.homeColors, set.awayColors, set.fill);
        if (set.night && !indoor) (crowd.material as THREE.MeshStandardMaterial).color.multiplyScalar(0.6);
        scene.add(crowd);
      } catch {
        // A building that won't draw leaves an open field: the game goes on.
      }
    }
    scene.add(buildSidelines(set.homeColors, set.awayColors));
    const stripe = (color: string) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, HALF_W * 2).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }));
      m.position.y = 0.015;
      m.visible = false;
      m.renderOrder = 1;
      scene.add(m);
      return m;
    };
    this.los = stripe("#2f6dff");
    this.gain = stripe("#ffd21f");
    this.squad = new Squad(scene, model, { at: spot, fig: 1 / 0.9144, up: 1, stretch: 1, ballSize: 1.15, hd: true });
  }

  /** Puts a play's men on the field and works out the camera's move for it. */
  setTrack(track: Track, teams: [string, string], offenseHome: boolean, seed: number): void {
    this.squad.setTrack(track, teams, offenseHome, seed);
    this.dir = track.dir >= 0 ? 1 : -1;
    const frames = track.pos[0].length / 2;
    const want = (f: number) => {
      const [bx, bz] = spot(track.ball[f * 3], track.ball[f * 3 + 1]);
      return [bx, bz, track.ball[f * 3 + 2]] as const;
    };
    // The camera leads the ball a little toward where the offense is going before the snap, then rides with it;
    // smoothed both ways in time so it neither lurches nor lags.
    const x = new Float32Array(frames), z = new Float32Array(frames), fov = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      const [bx, bz, bh] = want(f);
      x[f] = bx + (f <= (track.snapAt ?? 0) ? track.dir * 4 : 0);
      z[f] = bz * 0.85;
      // Wider when the ball is in the air high and long, as on a kick or a deep throw.
      let lo = bx, hi = bx;
      for (let i = 0; i < track.pos.length; i++) {
        if (track.team[i] === 2) continue;
        const px = track.pos[i][f * 2] - 50;
        if (Math.abs(px - bx) < 30) { lo = Math.min(lo, px); hi = Math.max(hi, px); }
      }
      const width = Math.max(26, hi - lo + 12) + bh * 1.2;
      const dist = BACK + HALF_W - z[f];
      fov[f] = Math.min(40, Math.max(13, (2 * Math.atan(width / 2 / Math.hypot(dist, HIGH)) * 180) / Math.PI / 1.6));
    }
    const smooth = (c: Float32Array, k: number) => {
      for (let f = 1; f < frames; f++) c[f] = c[f - 1] + (c[f] - c[f - 1]) * k;
      for (let f = frames - 2; f >= 0; f--) c[f] = c[f + 1] + (c[f] - c[f + 1]) * (1 - k);
    };
    smooth(x, 0.12); smooth(z, 0.08); smooth(fov, 0.06);
    this.path = { x, z, fov };
  }

  /** Lays the line of scrimmage and the line to gain (field positions; null hides one), as the broadcast does. */
  lines(los: number | null, gain: number | null): void {
    const put = (m: THREE.Mesh, x: number | null) => {
      m.visible = x !== null && x > 0 && x < 100;
      if (x !== null) m.position.x = x - 50;
    };
    put(this.los, los);
    put(this.gain, gain);
  }

  /** With no play to act out, the camera rests on the ball's spot. */
  rest(at: number | null): void {
    this.path = null;
    if (at !== null) this.resting = [at - 50, 0];
  }

  private aim(s: number): void {
    const cam = this.camera;
    let cx = this.resting[0], cz = this.resting[1], fov = 18;
    const t = this.squad.playing, p = this.path;
    if (t && p) {
      const last = p.x.length - 1;
      const fs = Math.max(0, Math.min(last, s * t.rate));
      const f = Math.floor(fs), g = Math.min(last, f + 1), k = fs - f;
      cx = p.x[f] + (p.x[g] - p.x[f]) * k;
      cz = p.z[f] + (p.z[g] - p.z[f]) * k;
      fov = p.fov[f] + (p.fov[g] - p.fov[f]) * k;
    }
    cx = Math.max(-62, Math.min(62, cx));
    if (this.replay) {
      // From the end zone, up a few rows and a little off the posts: a long lens framing about twenty yards across the ball.
      const ex = this.dir * 76, far = Math.max(14, Math.abs(ex - cx));
      cam.fov = Math.min(42, Math.max(7, (2 * Math.atan(11 / far) * 180) / Math.PI));
      cam.position.set(ex, 11, cz * 0.5 + 7);
      cam.lookAt(cx, 1.2, cz);
    } else {
      cam.fov = fov;
      cam.position.set(cx * 0.94, HIGH, HALF_W + BACK);
      cam.lookAt(cx, 0, cz - 2);
    }
    cam.updateProjectionMatrix();
    // The sun (or the light banks) high over the near side, its shadow box over what is on show.
    this.sun.position.set(cx - 35, 80, cz + 45);
    this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera;
    sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 10; sc.far = 220;
    sc.updateProjectionMatrix();
  }

  draw(s: number, cssW: number, cssH: number, dpr: number): void {
    const r = this.renderer;
    const ratio = Math.min(2, dpr);
    if (r.getPixelRatio() !== ratio) r.setPixelRatio(ratio);
    const size = r.getSize(new THREE.Vector2());
    if (size.x !== cssW || size.y !== cssH) r.setSize(cssW, cssH, false);
    this.camera.aspect = cssW / Math.max(1, cssH);
    this.squad.pose(s);
    this.aim(s);
    r.render(this.scene, this.camera);
  }

  /** A player's helmet on screen in CSS pixels, or null when he is off it. */
  headOnScreen(i: number, cssW: number, cssH: number): [number, number] | null {
    const v = this.squad.head(i);
    if (!v) return null;
    v.y += 0.35;
    v.project(this.camera);
    if (v.z > 1) return null;
    return [(v.x + 1) / 2 * cssW, (1 - v.y) / 2 * cssH];
  }

  down(i: number, s: number): boolean { return this.squad.down(i, s); }

  dispose(): void {
    this.squad.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
      for (const x of mats) { (x as THREE.MeshStandardMaterial).map?.dispose(); x.dispose(); }
    });
    this.scene.environment?.dispose();
    (this.scene.background as THREE.Texture | null)?.dispose?.();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
