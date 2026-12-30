// Night under the stadium lights: the light banks along the top of the stands, each a
// frame of lamps glowing into the dark with a halo round it, and the stands themselves
// falling away into shadow the higher they climb, as a night broadcast shows them.
import * as THREE from "three";

function lampTexture(): THREE.Texture {
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 96;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#1b1e24"; g.fillRect(0, 0, 256, 96);
  // Four rows of lamps, each a hot white centre fading out to the frame.
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 10; c++) {
      const x = 14 + c * 25.3, y = 13 + r * 23.3;
      const gr = g.createRadialGradient(x, y, 0, x, y, 11);
      gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.45, "#f4f6ff"); gr.addColorStop(1, "rgba(200,210,255,0)");
      g.fillStyle = gr; g.fillRect(x - 11, y - 11, 22, 22);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function haloTexture(): THREE.Texture {
  const cv = document.createElement("canvas");
  cv.width = 128; cv.height = 128;
  const g = cv.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,0.9)");
  gr.addColorStop(0.18, "rgba(235,240,255,0.45)");
  gr.addColorStop(0.5, "rgba(190,205,255,0.12)");
  gr.addColorStop(1, "rgba(160,180,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Banks of lights round the rim of the building (its bounding box, in scene yards): three over each sideline and one
 * at each corner, every one turned to the middle of the field.
 */
export function lightBanks(box: THREE.Box3): THREE.Group {
  const group = new THREE.Group();
  const lamp = new THREE.MeshBasicMaterial({ map: lampTexture(), toneMapped: false, side: THREE.DoubleSide, fog: false });
  const halo = new THREE.SpriteMaterial({ map: haloTexture(), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const frame = new THREE.MeshStandardMaterial({ color: 0x24272d, roughness: 0.7, metalness: 0.4 });
  const X = Math.max(70, box.max.x * 0.86), Z = Math.max(45, box.max.z * 0.86), Y = Math.max(28, box.max.y) + 3;
  const spots: [number, number][] = [
    [-32, -Z], [0, -Z * 1.02], [32, -Z], [-32, Z], [0, Z * 1.02], [32, Z],
    [-X * 0.92, -Z * 0.82], [X * 0.92, -Z * 0.82], [-X * 0.92, Z * 0.82], [X * 0.92, Z * 0.82],
  ];
  const panel = new THREE.PlaneGeometry(13, 4.9);
  const back = new THREE.BoxGeometry(13.6, 5.4, 0.5);
  const post = new THREE.BoxGeometry(0.5, 7, 0.5);
  for (const [x, z] of spots) {
    const bank = new THREE.Group();
    bank.position.set(x, Y, z);
    bank.lookAt(0, 0, 0);
    const face = new THREE.Mesh(panel, lamp);
    face.position.z = 0.27;
    const body = new THREE.Mesh(back, frame);
    const leg = new THREE.Mesh(post, frame);
    leg.position.set(0, -5.5, -0.4);
    const glow = new THREE.Sprite(halo);
    glow.scale.set(46, 30, 1);
    glow.position.z = 1.5;
    bank.add(body, face, leg, glow);
    group.add(bank);
  }
  return group;
}

/** How bright the stands stay under the lights at a height (yards) up a building this tall: the lower bowl in the spill, the top in the dark. */
export const STANDS_LOW = 0.16, STANDS_DROP = 0.12;
export const standsShade = (y: number, top: number): number => STANDS_LOW - STANDS_DROP * Math.min(1, Math.max(0, y / Math.max(10, top)));

/** Darkens a building's vertex colors by height. */
export function shadeStands(group: THREE.Object3D, top: number): void {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    const col = m.geometry?.getAttribute("color") as THREE.BufferAttribute | undefined;
    const pos = m.geometry?.getAttribute("position") as THREE.BufferAttribute | undefined;
    if (!col || !pos) {
      // The padded wall round the field has no vertex colors: it sits in the spill of the lights.
      const mat = m.material as THREE.MeshStandardMaterial | undefined;
      if (m.isMesh && mat?.color) mat.color.multiplyScalar(0.7);
      return;
    }
    for (let i = 0; i < col.count; i++) {
      const k = standsShade(pos.getY(i), top);
      col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
    }
    col.needsUpdate = true;
  });
}
