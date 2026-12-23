// The weather on the broadcast: rain as thin streaks slanting with the wind, or
// snow drifting down, in a box that follows the camera's view so it always
// falls in front of the lens. Every drop is placed by a hash of its index and
// moved in the shader by the clock, so nothing is updated per frame on the CPU.
import * as THREE from "three";

export type Precip = "none" | "rain" | "snow";

export interface WeatherLayer {
  object: THREE.Object3D;
  /** Seconds on the clock and the point the camera looks at (the box is centred between it and the lens). */
  update(sec: number, camera: THREE.Vector3, look: THREE.Vector3): void;
  dispose(): void;
}

/** The size of the box the drops fall through, in yards, and how fast they fall (yards a second). */
const BOX = new THREE.Vector3(70, 34, 50);

const VERT = /* glsl */ `
  attribute vec4 seed;
  uniform float time;
  uniform vec3 center;
  uniform vec3 box;
  uniform vec3 drift;
  uniform float fall;
  uniform float streak;
  uniform float size;
  varying float vFade;
  void main() {
    // Where this drop is now: its start in the box, carried down and along by the wind, wrapped round the box.
    vec3 p = seed.xyz * box + vec3(drift.x, -fall, drift.z) * (time + seed.w * 7.0);
    // Snow swirls a little as it falls.
    p.x += sin(time * 1.3 + seed.w * 31.0) * size * 0.35;
    p.z += cos(time * 1.1 + seed.w * 17.0) * size * 0.35;
    p = mod(p - center + box * 0.5, box) + center - box * 0.5;
    p.y = max(p.y, 0.0);
    // A rain streak's second end trails back along its fall.
    float tail = position.y;
    p -= normalize(vec3(drift.x, -fall, drift.z)) * streak * tail;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = size * 300.0 / max(1.0, -mv.z);
    // Thinner far off, so the air reads as a curtain rather than a wall.
    vFade = clamp(1.4 - (-mv.z) / 90.0, 0.15, 1.0);
  }
`;

const FRAG_RAIN = /* glsl */ `
  uniform vec3 color;
  uniform float opacity;
  varying float vFade;
  void main() { gl_FragColor = vec4(color, opacity * vFade); }
`;

const FRAG_SNOW = /* glsl */ `
  uniform vec3 color;
  uniform float opacity;
  varying float vFade;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(color, opacity * vFade * smoothstep(0.5, 0.15, d));
  }
`;

const rnd = (i: number, k: number) => {
  let h = (Math.imul(i + 11, 2654435761) ^ Math.imul(k + 3, 40503)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 8) / 16777216;
};

/**
 * Rain or snow for a game played outdoors. `wind` is in miles an hour and blows across the field from the near
 * side (the drops slant away from the camera); `amount` scales the number of drops for the quality setting.
 */
export function buildWeather(precip: Precip, wind: number, night: boolean, amount: number): WeatherLayer | null {
  if (precip === "none" || amount <= 0) return null;
  const rain = precip === "rain";
  const count = Math.round((rain ? 9000 : 6000) * amount);
  const geo = new THREE.BufferGeometry();
  const ends = rain ? 2 : 1;
  const pos = new Float32Array(count * ends * 3), seed = new Float32Array(count * ends * 4);
  for (let i = 0; i < count; i++) {
    const s = [rnd(i, 1), rnd(i, 2), rnd(i, 3), rnd(i, 4)];
    for (let e = 0; e < ends; e++) {
      const v = i * ends + e;
      pos[v * 3 + 1] = e; // which end of the streak
      seed.set(s, v * 4);
    }
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
  // The drops are moved in the shader: the bounds only need to keep three.js from culling the lot.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  // Wind pushes the drops across the field (yards a second at the drop, a little under the wind itself).
  const push = Math.min(30, wind) * 0.45 * (rain ? 1 : 0.6);
  const uniforms = {
    time: { value: 0 }, center: { value: new THREE.Vector3() }, box: { value: BOX.clone() },
    drift: { value: new THREE.Vector3(push * 0.35, 0, -push) }, fall: { value: rain ? 22 : 2.2 },
    streak: { value: rain ? 0.9 : 0 }, size: { value: rain ? 0 : 0.3 },
    color: { value: new THREE.Color(rain ? (night ? 0xc6d2e6 : 0xd7dee8) : 0xffffff) }, opacity: { value: rain ? (night ? 0.42 : 0.3) : 0.9 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: rain ? FRAG_RAIN : FRAG_SNOW, uniforms, transparent: true, depthWrite: false });
  const object = rain ? new THREE.LineSegments(geo, mat) : new THREE.Points(geo, mat);
  object.frustumCulled = false;
  object.renderOrder = 3;
  const mid = new THREE.Vector3();
  return {
    object,
    update(sec, camera, look) {
      uniforms.time.value = sec;
      // Centred a third of the way from the lens to the action, so the near drops are big and the far ones thin.
      mid.copy(camera).lerp(look, 0.45);
      mid.y = BOX.y / 2;
      uniforms.center.value.copy(mid);
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
