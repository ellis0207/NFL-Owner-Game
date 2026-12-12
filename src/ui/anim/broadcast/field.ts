// The broadcast field: grass mowed in five-yard bands, the lines and numbers of a
// real field to scale, end zones in the home club's color with its name in plain
// block letters (no logos), and the goal posts. One canvas texture, drawn once per
// game. Scene units are yards: the middle of the field is the origin, the goal
// lines are at x = -50 and 50, the near sideline (the camera's) at z = +26.67.
import * as THREE from "three";

export const HALF_W = 160 / 6;
const LEN = 130, WID = 64, PX = 24;

const shade = (hex: string, k: number) => {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * 0.9), Math.max(0.12, Math.min(0.6, hsl.l * k)));
  return `#${c.getHexString()}`;
};

/** The field's texture. `turf` lays synthetic grass: brighter, even, no wear. */
function paint(team: { name: string; colors: [string, string] }, turf: boolean): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = LEN * PX; cv.height = WID * PX;
  const g = cv.getContext("2d")!;
  const X = (x: number) => (x + LEN / 2) * PX, Z = (z: number) => (z + WID / 2) * PX;
  const base = turf ? ["#3f7d3a", "#478a41"] : ["#3d6e2c", "#4a7d35"];
  g.fillStyle = turf ? "#3a7236" : "#3a6529";
  g.fillRect(0, 0, cv.width, cv.height);
  // Mowing bands, five yards wide, run the length of the field and on into the end zones.
  for (let x = -65; x < 65; x += 5) {
    g.fillStyle = base[((x + 65) / 5) % 2];
    g.fillRect(X(x), Z(-HALF_W - 2), 5 * PX + 1, (HALF_W * 2 + 4) * PX);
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

export interface FieldParts { group: THREE.Group; texture: THREE.Texture }

export function buildField(team: { name: string; colors: [string, string] }, turf: boolean, maxAniso: number): FieldParts {
  const group = new THREE.Group();
  const texture = new THREE.CanvasTexture(paint(team, turf));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAniso;
  texture.generateMipmaps = true;
  const geo = new THREE.PlaneGeometry(LEN, WID);
  geo.rotateX(-Math.PI / 2);
  const grass = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texture, roughness: turf ? 0.8 : 0.93, metalness: 0 }));
  grass.receiveShadow = true;
  group.add(grass);
  // Out past the apron: a wide darker margin so no seam shows under the stands.
  const around = new THREE.Mesh(new THREE.PlaneGeometry(260, 180).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: turf ? "#2e5a2b" : "#2f5524", roughness: 0.95 }));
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
