// The broadcast field: grass mowed in five-yard bands, the lines and numbers of a
// real field to scale, end zones in the home club's color with its name in plain
// block letters, a made-up midfield shield with the club's letters (no real logos),
// wear between the hashes on natural grass, the team areas past the sidelines, and
// the goal posts. One canvas texture, drawn once per game, with a fine tiled grass
// detail laid over it in the shader so the turf holds up close. Scene units are yards: the middle of the field is the origin, the goal
// lines are at x = -50 and 50, the near sideline (the camera's) at z = +26.67.
import * as THREE from "three";

export const HALF_W = 160 / 6;
const LEN = 130, WID = 78, PX = 24;
/** The team areas run between the 32-yard lines, from the six-foot border back to the benches. */
export const BOX = 18, BENCH = HALF_W + 9;

const shade = (hex: string, k: number) => {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * 0.9), Math.max(0.12, Math.min(0.6, hsl.l * k)));
  return `#${c.getHexString()}`;
};

/** The field's texture. `turf` lays synthetic grass: brighter, even, no wear. */
function paint(team: Team, turf: boolean): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = LEN * PX; cv.height = WID * PX;
  const g = cv.getContext("2d")!;
  const X = (x: number) => (x + LEN / 2) * PX, Z = (z: number) => (z + WID / 2) * PX;
  const base = turf ? ["#356c31", "#3f7a39"] : ["#325d24", "#426f2f"];
  // Past the border the apron is a shade darker and worn by traffic.
  g.fillStyle = turf ? "#2f6230" : "#335a25";
  g.fillRect(0, 0, cv.width, cv.height);
  // Mowing bands, five yards wide, run the length of the field and on into the end zones.
  for (let x = -65; x < 65; x += 5) {
    g.fillStyle = base[((x + 65) / 5) % 2];
    g.fillRect(X(x), Z(-HALF_W - 2), 5 * PX + 1, (HALF_W * 2 + 4) * PX);
  }
  // Natural grass wears where the players stand most: between the hashes from 20 to 20, worst at midfield, and
  // in front of each goal. Soft blotches of thin, tan turf, drawn under the paint.
  if (!turf) {
    let w = 11;
    const r = () => { w = (w * 1103515245 + 12345) >>> 0; return ((w >>> 8) & 65535) / 65536; };
    const blot = (x: number, z: number, rad: number, a: number) => {
      const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rad * PX);
      gr.addColorStop(0, `rgba(122,108,62,${a})`); gr.addColorStop(1, "rgba(122,108,62,0)");
      g.fillStyle = gr; g.fillRect(X(x - rad), Z(z - rad), rad * 2 * PX, rad * 2 * PX);
    };
    for (let i = 0; i < 90; i++) {
      const x = (r() - 0.5) * 70, z = (r() - 0.5) * 12;
      blot(x, z, 1.5 + r() * 3.5, (0.16 + r() * 0.2) * (1 - Math.abs(x) / 50));
    }
    for (const s of [-1, 1]) for (let i = 0; i < 14; i++) blot(s * (44 + r() * 8), (r() - 0.5) * 8, 1 + r() * 2.5, 0.12 + r() * 0.12);
  }
  // The team areas: a white box from the 32 to the 32 on each side, set back from the border, where the benches sit.
  g.strokeStyle = "#f4f4ef";
  g.lineWidth = 0.13 * PX;
  for (const s of [-1, 1]) {
    const z0 = s * (HALF_W + 2), z1 = s * (BENCH + 2.5);
    g.strokeRect(X(-BOX), Z(Math.min(z0, z1)), BOX * 2 * PX, Math.abs(z1 - z0) * PX);
    // The coaches' box: a broken line two yards in from the team area.
    g.setLineDash([0.6 * PX, 0.5 * PX]);
    g.beginPath(); g.moveTo(X(-BOX), Z(s * (HALF_W + 4))); g.lineTo(X(BOX), Z(s * (HALF_W + 4))); g.stroke();
    g.setLineDash([]);
  }
  // End zones in the home color.
  const ez = shade(team.colors[0], 0.9);
  g.fillStyle = ez;
  for (const s of [-1, 1]) g.fillRect(X(s < 0 ? -60 : 50), Z(-HALF_W), 10 * PX, HALF_W * 2 * PX);
  g.strokeStyle = g.fillStyle = "#f4f4ef";
  const line = (x1: number, z1: number, x2: number, z2: number, w = 0.11) => {
    g.lineWidth = w * PX;
    g.beginPath(); g.moveTo(X(x1), Z(z1)); g.lineTo(X(x2), Z(z2)); g.stroke();
  };
  // The border: six feet of white round the field of play.
  g.lineWidth = 2 * PX;
  g.strokeRect(X(-61), Z(-HALF_W - 1), 122 * PX, (HALF_W * 2 + 2) * PX);
  for (let x = -50; x <= 50; x += 5) line(x, -HALF_W, x, HALF_W, x % 50 === 0 ? 0.22 : 0.11);
  // One-yard marks along both sidelines and both rows of hashes (70 ft 9 in in from each sideline).
  const hash = HALF_W - 70.75 / 3;
  for (let x = -49; x <= 49; x++) {
    if (x % 5 === 0) continue;
    for (const s of [-1, 1]) {
      line(x, s * HALF_W, x, s * (HALF_W - 0.67));
      line(x, s * hash - 0.33, x, s * hash + 0.33);
    }
  }
  // The try line, two yards out.
  for (const s of [-1, 1]) line(s * 48, -0.5, s * 48, 0.5);
  // Numbers every ten yards, six feet tall with their tops nine yards in from each sideline, and arrows toward the
  // nearer goal.
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `700 ${2 * PX * 1.12}px "Arial Narrow", Arial, sans-serif`;
  for (let x = -40; x <= 40; x += 10) {
    const n = String(50 - Math.abs(x));
    for (const s of [-1, 1]) {
      g.save();
      g.translate(X(x), Z(s * (HALF_W - 8)));
      if (s < 0) g.rotate(Math.PI);
      g.fillText(n[0], -0.75 * PX, 0);
      g.fillText(n[1] ?? "", 0.75 * PX, 0);
      if (x !== 0) {
        const dir = x < 0 ? -1 : 1;
        g.beginPath();
        g.moveTo(dir * (s < 0 ? -1 : 1) * 2.3 * PX, -0.25 * PX);
        g.lineTo(dir * (s < 0 ? -1 : 1) * 2.0 * PX, -0.6 * PX);
        g.lineTo(dir * (s < 0 ? -1 : 1) * 2.0 * PX, 0.1 * PX);
        g.closePath(); g.fill();
      }
      g.restore();
    }
  }
  // At midfield, the club's own shield: made up for this game (no real logos), the club's letters on its colors.
  {
    const [c0, c1] = team.colors;
    const edge = c1 === c0 ? "#f4f4ef" : c1;
    g.save();
    g.translate(X(0), Z(0));
    const shield = (k: number) => {
      const w = 4.2 * PX * k, h = 5.0 * PX * k;
      g.beginPath();
      g.moveTo(-w, -h); g.lineTo(w, -h); g.lineTo(w, -h * 0.1);
      g.quadraticCurveTo(w * 0.95, h * 0.7, 0, h * 1.05);
      g.quadraticCurveTo(-w * 0.95, h * 0.7, -w, -h * 0.1);
      g.closePath();
    };
    g.globalAlpha = 0.92;
    shield(1.08); g.fillStyle = "#f4f4ef"; g.fill();
    shield(1.0); g.fillStyle = edge; g.fill();
    shield(0.86); g.fillStyle = shade(c0, 1); g.fill();
    g.fillStyle = edge;
    g.fillRect(-3.6 * PX, -3.1 * PX, 7.2 * PX, 0.55 * PX);
    g.font = `900 ${3.4 * PX}px "Arial Black", Arial, sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 0.3 * PX; g.strokeStyle = edge;
    g.strokeText(team.abbr, 0, 0.7 * PX);
    g.fillStyle = "#f6f6f1";
    g.fillText(team.abbr, 0, 0.7 * PX);
    g.restore();
    g.globalAlpha = 1;
  }
  // The club's name across each end zone, reading toward the field.
  const word = team.name.toUpperCase();
  for (const s of [-1, 1]) {
    g.save();
    g.translate(X(s * 55), Z(0));
    g.rotate(s < 0 ? -Math.PI / 2 : Math.PI / 2);
    g.font = `800 ${5.2 * PX}px "Arial Black", Arial, sans-serif`;
    g.lineWidth = 0.35 * PX; g.lineJoin = "round";
    g.strokeStyle = team.colors[1] === team.colors[0] ? "#111" : team.colors[1];
    const w = g.measureText(word).width;
    const k = Math.min(1, (HALF_W * 1.7 * PX) / w);
    g.scale(k, 1);
    g.strokeText(word, 0, 0);
    g.fillStyle = "#f6f6f1";
    g.fillText(word, 0, 0);
    g.restore();
  }
  // Grain: grass is never one color. A light speckle over everything that isn't paint.
  const img = g.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  let seed = 7;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const n = ((seed >>> 16) & 255) / 255 - 0.5;
    const paintPx = d[i] > 200 && d[i + 1] > 200;
    const k = paintPx ? 6 : turf ? 10 : 22;
    d[i] += n * k; d[i + 1] += n * k * 1.1; d[i + 2] += n * k * 0.6;
  }
  g.putImageData(img, 0, 0);
  return cv;
}

/** A small tile of grass blades, repeated every yard and a half over the painted field. */
function bladeTile(turf: boolean): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#808080"; g.fillRect(0, 0, 256, 256);
  let w = 3;
  const r = () => { w = (w * 1103515245 + 12345) >>> 0; return ((w >>> 8) & 65535) / 65536; };
  for (let i = 0; i < (turf ? 2600 : 4200); i++) {
    const x = r() * 256, y = r() * 256, len = turf ? 3 + r() * 3 : 4 + r() * 9, a = (r() - 0.5) * 0.9;
    const v = Math.round(70 + r() * 120);
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = turf ? 1.4 : 1 + r();
    // Each blade wraps round the tile's edges so the repeat never shows a seam.
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
      g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.sin(a) * len, y + dy - Math.cos(a) * len); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export interface FieldParts { group: THREE.Group; texture: THREE.Texture }
export interface Team { name: string; abbr: string; colors: [string, string] }

/** What the weather has done to the field: `wet` darkens it and gives it a sheen, `snow` lays a white cover (0 to 1). */
export interface Ground { wet: number; snow: number }

export function buildField(team: Team, turf: boolean, maxAniso: number, ground: Ground = { wet: 0, snow: 0 }): FieldParts {
  const group = new THREE.Group();
  const texture = new THREE.CanvasTexture(paint(team, turf));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAniso;
  texture.generateMipmaps = true;
  const geo = new THREE.PlaneGeometry(LEN, WID);
  geo.rotateX(-Math.PI / 2);
  const blades = bladeTile(turf);
  blades.anisotropy = maxAniso;
  const mat = new THREE.MeshStandardMaterial({ map: texture, roughness: (turf ? 0.8 : 0.93) - ground.wet * 0.4, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.blades = { value: blades };
    shader.uniforms.wet = { value: ground.wet };
    shader.uniforms.snow = { value: ground.snow };
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D blades;\nuniform float wet;\nuniform float snow;\n" +
        "float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n" +
        "float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);\n" +
        "  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }")
      .replace("#include <map_fragment>", `#include <map_fragment>
        float bl = texture2D(blades, vMapUv * vec2(${(LEN / 1.5).toFixed(1)}, ${(WID / 1.5).toFixed(1)})).r;
        float far = texture2D(blades, vMapUv * vec2(${(LEN / 9).toFixed(1)}, ${(WID / 9).toFixed(1)})).r;
        diffuseColor.rgb *= mix(0.72, 1.2, bl) * mix(0.9, 1.08, far);
        // Rain darkens the grass; snow lies in drifts, thinner where it has been trodden and swept off the paint.
        diffuseColor.rgb *= 1.0 - wet * 0.28;
        float paintMark = step(0.55, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
        vec2 yd = vMapUv * vec2(${LEN.toFixed(1)}, ${WID.toFixed(1)});
        float blob = vnoise(yd / 7.0) * 0.65 + vnoise(yd / 2.3) * 0.25 + far * 0.1;
        float drift = smoothstep(0.38, 0.55, blob) * snow * 0.88 * (1.0 - paintMark);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.93), drift);`);
  };
  mat.customProgramCacheKey = () => "grass2";
  const grass = new THREE.Mesh(geo, mat);
  grass.receiveShadow = true;
  group.add(grass);
  // Out past the apron: a wide darker margin so no seam shows under the stands.
  const around = new THREE.Mesh(new THREE.PlaneGeometry(260, 180).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: new THREE.Color(turf ? "#2e5a2b" : "#2f5524").lerp(new THREE.Color("#d9dee6"), ground.snow * 0.8), roughness: 0.95 }));
  around.position.y = -0.02;
  around.receiveShadow = true;
  group.add(around);
  // Goal posts: the base post a yard behind the end line, the gooseneck out to it, the crossbar ten feet up and
  // uprights 18 ft 6 in apart running 35 ft above it.
  const yellow = new THREE.MeshStandardMaterial({ color: "#f2c230", roughness: 0.45, metalness: 0.2 });
  const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), yellow);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.castShadow = true;
    group.add(m);
  };
  const cross = 10 / 3, half = 18.5 / 6, top = cross + 35 / 3;
  for (const s of [-1, 1]) {
    const x = s * 60;
    bar(new THREE.Vector3(x + s * 1.6, 0, 0), new THREE.Vector3(x + s * 1.6, cross - 0.6, 0), 0.12);
    bar(new THREE.Vector3(x + s * 1.6, cross - 0.6, 0), new THREE.Vector3(x, cross, 0), 0.1);
    bar(new THREE.Vector3(x, cross, -half), new THREE.Vector3(x, cross, half), 0.07);
    for (const z of [-half, half]) bar(new THREE.Vector3(x, cross, z), new THREE.Vector3(x, top, z), 0.055);
    // The pad round the base.
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2, 14), new THREE.MeshStandardMaterial({ color: "#1f2a44", roughness: 0.7 }));
    pad.position.set(x + s * 1.6, 1, 0);
    group.add(pad);
  }
  return { group, texture };
}
