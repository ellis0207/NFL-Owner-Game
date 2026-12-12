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

export function buildCrowd(bowl: Bowl, home: [string, string], away: [string, string], fill: number): THREE.InstancedMesh {
  const plain = ["#f2f2f0", "#2b2d31", "#5b6b84", "#8a8f96", "#3e4a3c", "#a8432f"];
  const spots: { at: THREE.Vector3; color: THREE.Color; keep: number }[] = [];
  let top = 1;
  for (const s of bowl.seats) top = Math.max(top, s.at.y);
  bowl.seats.forEach((s, i) => {
    // Each Lab sample stands for a few seats along its row.
    for (let k = 0; k < 3; k++) {
      const r = rnd(i, k + 7);
      const hex = r < 0.5 ? home[0] : r < 0.66 ? home[1] : r < 0.76 ? away[0] : plain[Math.floor(rnd(i, k + 3) * plain.length)];
      const along = new THREE.Vector3(-s.at.z, 0, s.at.x).normalize().multiplyScalar((k - 1) * 0.42);
      // Who stays home when the house isn't full: the upper rows and the end zones empty out first.
      const end = Math.min(1, Math.abs(s.at.x) / 90);
      spots.push({ at: s.at.clone().add(along), color: new THREE.Color(hex), keep: rnd(i, k) * 0.55 + (s.at.y / top) * 0.3 + end * 0.15 });
    }
  });
  // Exactly the share of seats the crowd fills, the best ones taken first.
  spots.sort((a, b) => a.keep - b.keep);
  spots.length = Math.round(spots.length * Math.max(0, Math.min(1, fill)));
  const geo = new THREE.PlaneGeometry(0.62, 1.0);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ map: fanTexture(), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vSkin;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSkin = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSkin;")
      .replace("#include <map_fragment>", "vec4 fan = texture2D(map, vMapUv);\ndiffuseColor.a = max(fan.r, fan.g);")
      .replace("#include <color_fragment>", `vec3 skin = mix(vec3(0.16, 0.08, 0.04), vec3(0.75, 0.52, 0.38), vSkin);
        diffuseColor.rgb = mix(diffuseColor.rgb * vColor.rgb, skin, fan.g);`);
  };
  mat.customProgramCacheKey = () => "crowd";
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
  return mesh;
}
