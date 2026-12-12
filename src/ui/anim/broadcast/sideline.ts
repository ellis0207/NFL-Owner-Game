// The sidelines: each club's bench in its team area, with the men not on the field
// standing in front of it and a few coaches in dark club gear. The home club stands
// on the far side, across from the press box, as on most broadcasts. Everyone here
// is a flat card in the club's kit (one draw call a side); the players on the field
// are the real 3D models.
import * as THREE from "three";
import { BENCH, BOX, HALF_W } from "./field";

/** A standing player's outline: jersey in red, pants in green, helmet in blue, shoes and socks black. */
function standerTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 128;
  const g = c.getContext("2d")!;
  // Shoes and lower legs.
  g.fillStyle = "#000";
  g.fillRect(19, 104, 10, 22); g.fillRect(35, 104, 10, 22);
  // Pants to the knee.
  g.fillStyle = "#00ff00";
  g.fillRect(18, 68, 13, 38); g.fillRect(33, 68, 13, 38); g.fillRect(18, 64, 28, 10);
  // Jersey over shoulder pads, and the arms.
  g.fillStyle = "#ff0000";
  g.beginPath();
  g.moveTo(8, 34); g.quadraticCurveTo(32, 20, 56, 34); g.lineTo(50, 68); g.lineTo(14, 68); g.closePath(); g.fill();
  g.fillRect(6, 34, 8, 30); g.fillRect(50, 34, 8, 30);
  // Hands.
  g.fillStyle = "#000"; g.fillRect(6, 62, 8, 7); g.fillRect(50, 62, 8, 7);
  // Helmet.
  g.fillStyle = "#0000ff";
  g.beginPath(); g.ellipse(32, 16, 11, 12, 0, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const rnd = (i: number, k: number) => {
  let h = (Math.imul(i + 31, 2654435761) ^ Math.imul(k + 9, 40503)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 8) / 16777216;
};

function side(tex: THREE.Texture, s: 1 | -1, jersey: string, pants: string, helmet: string, coach: string): THREE.Group {
  const group = new THREE.Group();
  // The bench: a long seat with a back panel in the club's jersey color, and a dark table at each end.
  const seat = new THREE.Mesh(new THREE.BoxGeometry(BOX * 2 - 8, 0.5, 0.6), new THREE.MeshStandardMaterial({ color: "#2a2d33", roughness: 0.6 }));
  seat.position.set(0, 0.25, s * (BENCH + 1.2));
  const back = new THREE.Mesh(new THREE.BoxGeometry(BOX * 2 - 8, 0.55, 0.12), new THREE.MeshStandardMaterial({ color: jersey, roughness: 0.55 }));
  back.position.set(0, 0.72, s * (BENCH + 1.55));
  for (const m of [seat, back]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }
  for (const x of [-BOX + 2.2, BOX - 2.2]) {
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.7), new THREE.MeshStandardMaterial({ color: "#3a3f47", roughness: 0.5 }));
    table.position.set(x, 0.45, s * (BENCH + 1));
    table.castShadow = true;
    group.add(table);
  }

  const geo = new THREE.PlaneGeometry(1.0, 2.1);
  geo.translate(0, 1.05, 0);
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide });
  const P = new THREE.Color(pants), H = new THREE.Color(helmet);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.pants = { value: P };
    shader.uniforms.helmet = { value: H };
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 pants;\nuniform vec3 helmet;")
      .replace("#include <map_fragment>", "vec4 kit = texture2D(map, vMapUv);\ndiffuseColor.a = kit.a;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = vColor.rgb * kit.r + pants * kit.g + helmet * kit.b + vec3(0.02) * (1.0 - max(kit.r, max(kit.g, kit.b)));");
  };
  mat.customProgramCacheKey = () => "sideline";
  const N = 46;
  const men = new THREE.InstancedMesh(geo, mat, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), at = new THREE.Vector3();
  const J = new THREE.Color(jersey), C = new THREE.Color(coach);
  for (let i = 0; i < N; i++) {
    // Most crowd the front of the team area to watch; a few sit back by the bench. The last few are coaches.
    const coachy = i >= N - 6;
    const x = coachy ? (rnd(i, 1) - 0.5) * 14 : (rnd(i, 1) - 0.5) * (BOX * 2 - 4);
    const z = coachy ? HALF_W + 3 + rnd(i, 2) : HALF_W + 4.5 + rnd(i, 2) * (rnd(i, 4) < 0.8 ? 2.2 : 4.5);
    at.set(x, 0, s * z);
    // Everyone turns toward the field, a little each way.
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (s > 0 ? Math.PI : 0) + (rnd(i, 3) - 0.5) * 0.5);
    const tall = 0.92 + rnd(i, 5) * 0.14;
    sc.set(tall * (coachy ? 0.9 : 1), tall * (coachy ? 0.92 : 1), 1);
    m.compose(at, q, sc);
    men.setMatrixAt(i, m);
    men.setColorAt(i, coachy ? C : J);
  }
  men.instanceMatrix.needsUpdate = true;
  if (men.instanceColor) men.instanceColor.needsUpdate = true;
  men.castShadow = true;
  group.add(men);
  return group;
}

/** Both sidelines: the home club across the field in its colors, the visitors on the near side in white. */
export function buildSidelines(home: [string, string], away: [string, string]): THREE.Group {
  const tex = standerTexture();
  const g = new THREE.Group();
  g.add(side(tex, -1, home[0], "#e9e9e4", home[1] === home[0] ? "#d8d8d8" : home[1], "#1d2026"));
  g.add(side(tex, 1, "#f2f2ee", away[0], away[0], "#1d2026"));
  return g;
}
