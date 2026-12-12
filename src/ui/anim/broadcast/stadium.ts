// The home club's building around the broadcast field: the Stadium Lab's own model
// of it (src/lab, the same one the Stadium Lab page draws), lit by the scene's sun
// or lights instead of the Lab's painted shading, and its seat samples filled with
// a crowd. The Lab measures in yards with the field's middle at the origin and the
// suites on the -Z side; the broadcast scene turns it half round so the press box
// and the main camera sit on the near (+Z) sideline.
import * as THREE from "three";
import { buildModel } from "../../../lab/geometry.js";
import type { LabConfig, LabVenue } from "../../../lab/types";

/** The Lab's field sits this high; the broadcast field is at zero. */
const FIELD_Y = 0.45;

/** Clubs whose bowl the Lab draws square-cornered, and those it draws nearly round (as geometry.js does). */
const SQUARE = ["TEN", "TB", "SEA", "BAL", "MIA", "MIN", "IND", "DET", "HOU", "PHI", "SF", "JAX", "CIN", "NE", "WAS"];
const ROUND = ["NO", "LV", "KC", "ARI"];

/**
 * The padded wall in front of the first row, all the way round, in the home color with a dark cap: the Lab starts
 * its lower bowl at this line two yards up, and the ground between it and the field is the sideline apron.
 */
function frontWall(v: LabVenue, c: LabConfig, color: string): THREE.Mesh {
  const rect = c.custom ? c.shape === "rectangular" : SQUARE.includes(v.id);
  const n = rect ? 4.1 : ROUND.includes(v.id) ? 2.15 : 2.65;
  const X = 75.7, Z = 40.5, top = 1.9 - FIELD_Y;
  const at = (t: number): [number, number] => [X * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** (2 / n), Z * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** (2 / n)];
  const pos: number[] = [], N = 160;
  for (let i = 0; i < N; i++) {
    const [x0, z0] = at((i * Math.PI * 2) / N), [x1, z1] = at(((i + 1) * Math.PI * 2) / N);
    pos.push(x0, -0.05, z0, x1, -0.05, z1, x1, top, z1, x0, -0.05, z0, x1, top, z1, x0, top, z0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.75, side: THREE.DoubleSide }));
}

export interface Bowl {
  group: THREE.Group;
  /** Seat samples in scene space, with the color the Lab paints that seat. */
  seats: { at: THREE.Vector3; color: number }[];
  roof: THREE.Object3D | null;
}

/** The building as meshes in vertex colors, without the Lab's own field drawing. */
export function buildBowl(v: LabVenue, c: LabConfig): Bowl {
  const g = buildModel(v, c);
  const parts = new Map<string, number[][]>();
  for (const f of g.faces) {
    if (f.group === "field" || f.texture) continue;
    const key = f.group === "roof" ? "roof" : "body";
    let p = parts.get(key);
    if (!p) parts.set(key, (p = [[], []]));
    const r = ((f.rgb >> 16) & 255) / 255, gg = ((f.rgb >> 8) & 255) / 255, b = (f.rgb & 255) / 255;
    for (const i of f.v) {
      const [x, y, z] = g.vertices[i];
      p[0].push(x, y - FIELD_Y, z);
      p[1].push(r, gg, b);
    }
  }
  const group = new THREE.Group();
  let roof: THREE.Object3D | null = null;
  for (const [key, [pos, col]] of parts) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const lin = col.map((x) => Math.pow(x, 2.2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(lin, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = key === "roof";
    group.add(mesh);
    if (key === "roof") roof = mesh;
  }
  const wall = frontWall(v, c, c.color);
  wall.receiveShadow = true;
  group.add(wall);
  group.rotation.y = Math.PI;
  const turn = new THREE.Matrix4().makeRotationY(Math.PI);
  const seats = g.seats.map(([i, color]) => {
    const [x, y, z] = g.vertices[i];
    return { at: new THREE.Vector3(x, y - FIELD_Y, z).applyMatrix4(turn), color };
  });
  return { group, seats, roof };
}
