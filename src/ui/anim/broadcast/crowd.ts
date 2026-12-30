// The crowd: a figure on every seat the Lab samples, up to the game's attendance,
// each a flat card turned toward the field (drawn in one call). Shirts lean to the
// home colors, with the visitors' and plain clothes mixed in. Everyone in it is
// made up.
import * as THREE from "three";
import type { Bowl } from "./stadium";

/** A seated fan's outline: the head in the green channel, the body in red, so the shader can color each. */
function fanTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 32; c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ff0000";
  g.beginPath(); g.ellipse(16, 46, 13, 18, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(3, 44, 26, 20);
  g.fillStyle = "#00ff00";
  g.beginPath(); g.arc(16, 18, 9, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const rnd = (i: number, k: number) => {
  let h = (Math.imul(i + 17, 2654435761) ^ Math.imul(k + 5, 40503)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 8) / 16777216;
};

/** The crowd's mood, set each frame: how worked up the home fans and the visitors' fans are (0 to 1), and the clock. */
export interface CrowdMood { time: { value: number }; home: { value: number }; away: { value: number } }

/**
 * `perSeat` is how many fans each Lab seat sample stands for (3 at full quality, fewer on a slower device); the
 * share of seats filled is the same at any quality.
 */
/**
 * Under the lights (night given as how bright the lowest rows stay, how much of that the top rows lose, and the
 * building's height) the stands fall away into the dark, faces and all, and here and there a phone's flash goes off.
 */
export interface CrowdNight { low: number; drop: number; top: number }

export function buildCrowd(bowl: Bowl, home: [string, string], away: [string, string], fill: number, perSeat = 3, night: CrowdNight | null = null): { mesh: THREE.InstancedMesh; mood: CrowdMood } {
  const plain = ["#f2f2f0", "#2b2d31", "#5b6b84", "#8a8f96", "#3e4a3c", "#a8432f"];
  const spots: { at: THREE.Vector3; color: THREE.Color; keep: number; side: number }[] = [];
  let top = 1;
  for (const s of bowl.seats) top = Math.max(top, s.at.y);
  bowl.seats.forEach((s, i) => {
    // Each Lab sample stands for a few seats along its row.
    for (let k = 0; k < perSeat; k++) {
      const r = rnd(i, k + 7);
      const hex = r < 0.5 ? home[0] : r < 0.66 ? home[1] : r < 0.76 ? away[0] : plain[Math.floor(rnd(i, k + 3) * plain.length)];
      const along = new THREE.Vector3(-s.at.z, 0, s.at.x).normalize().multiplyScalar((k - (perSeat - 1) / 2) * 1.26 / perSeat);
      // Who stays home when the house isn't full: the upper rows and the end zones empty out first.
      const end = Math.min(1, Math.abs(s.at.x) / 90);
      // Who cheers for whom: the visitors' shirts for the visitors, everyone else (home colors and plain clothes) for the home club.
      const side = r >= 0.66 && r < 0.76 ? 0 : 1;
      spots.push({ at: s.at.clone().add(along), color: new THREE.Color(hex), keep: rnd(i, k) * 0.55 + (s.at.y / top) * 0.3 + end * 0.15, side });
    }
  });
  // Exactly the share of seats the crowd fills, the best ones taken first.
  spots.sort((a, b) => a.keep - b.keep);
  spots.length = Math.round(spots.length * Math.max(0, Math.min(1, fill)));
  const geo = new THREE.PlaneGeometry(0.62, 1.0);
  geo.translate(0, 0.5, 0);
  geo.setAttribute("fanSide", new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, spots.length)).map((_, i) => spots[i]?.side ?? 1), 1));
  const mood: CrowdMood = { time: { value: 0 }, home: { value: 0 }, away: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ map: fanTexture(), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.crowdTime = mood.time;
    shader.uniforms.homeMood = mood.home;
    shader.uniforms.awayMood = mood.away;
    shader.uniforms.nightShade = { value: night ? new THREE.Vector3(night.low, night.drop, night.top) : new THREE.Vector3(1, 0, 0) };
    // A fan's mood stands him up and, past a point, has him jumping, each to his own beat; a calm crowd only shifts.
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
        varying float vSkin;
        varying float vShade;
        varying float vFlash;
        attribute float fanSide;
        uniform float crowdTime, homeMood, awayMood;
        uniform vec3 nightShade;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vSkin = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
        float beat = fract(sin(float(gl_InstanceID) * 78.233) * 12543.31);
        float mood = mix(awayMood, homeMood, fanSide) * (0.55 + 0.45 * beat);
        transformed.y *= 1.0 + smoothstep(0.15, 0.5, mood) * 0.32;
        transformed.y += smoothstep(0.45, 0.9, mood) * abs(sin(crowdTime * (6.0 + beat * 3.0) + beat * 6.283)) * 0.45;
        transformed.x += sin(crowdTime * (1.2 + beat) + beat * 40.0) * 0.04 * (1.0 + mood * 3.0) * position.y;
        float rowY = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;
        vShade = nightShade.x - nightShade.y * clamp(rowY / max(10.0, nightShade.z), 0.0, 1.0);
        float slot = floor(crowdTime * 5.0 + beat * 7.0);
        vFlash = nightShade.z > 0.0 ? step(0.9988, fract(sin(float(gl_InstanceID) * 91.7 + slot * 17.31) * 43758.5453)) : 0.0;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSkin;\nvarying float vShade;\nvarying float vFlash;")
      .replace("#include <map_fragment>", "vec4 fan = texture2D(map, vMapUv);\ndiffuseColor.a = max(fan.r, fan.g);")
      .replace("#include <color_fragment>", `vec3 skin = mix(vec3(0.16, 0.08, 0.04), vec3(0.75, 0.52, 0.38), vSkin);
        diffuseColor.rgb = mix(diffuseColor.rgb * vColor.rgb, skin, fan.g) * vShade;`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(3.5) * vFlash * fan.g;");
  };
  mat.customProgramCacheKey = () => "crowd3";
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  spots.forEach((s, i) => {
    // Facing the field: turned toward the middle, a few standing.
    const yaw = Math.atan2(-s.at.x, -s.at.z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const stand = rnd(i, 21) < 0.12 ? 1.35 : 1;
    sc.set(1, stand, 1);
    m.compose(s.at, q, sc);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, s.color);
  });
  mesh.count = spots.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return { mesh, mood };
}
