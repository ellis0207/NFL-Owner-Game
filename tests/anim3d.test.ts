// The 3D players posed off-screen (no WebGL): the ball rides in the carrier's hand, not at his feet.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SCHEDULE } from "../src/engine/league";
import { newGame } from "../src/engine/season";
import { simulateGame } from "../src/engine/sim";
import type { PlayBook } from "../src/ui/anim/book";
import { buildTrack } from "../src/ui/anim/build";
import { Squad, toGlb, type Model3D } from "../src/ui/anim/Players3D";

// Jersey numbers are painted on a canvas; a stand-in that draws nothing is enough here.
const ctx: unknown = new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
(globalThis as unknown as { document: unknown }).document ??= { createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }) };

async function load(file: string): Promise<Model3D> {
  const gltf = await new GLTFLoader().parseAsync(toGlb(readFileSync(file, "utf8")), "");
  const ball = gltf.scene.getObjectByName("football")!;
  ball.removeFromParent();
  return { scene: gltf.scene.getObjectByName("player")!, clips: new Map(gltf.animations.map((c) => [c.name, c])), ball };
}

describe("3D players", () => {
  it.each(["assets/anim/player-hd.json", "assets/anim/player3d.json"])("hold the ball in a hand (%s)", async (file) => {
    const model = await load(file);
    const book = JSON.parse(readFileSync("assets/anim/plays.json", "utf8")) as PlayBook;
    const s = newGame("DET", "Owner", { capRules: "real" } as never, 7);
    const g = SCHEDULE.filter((x) => x.type === "REG")[0];
    const out = simulateGame(s, g, g.away, g.home);
    const sq = new Squad(new THREE.Scene(), model, { at: (x, y) => [x - 50, -y], fig: 1 / 0.9144, up: 1, stretch: 1, ballSize: 1.15, hd: true });
    let checked = 0;
    for (let n = 0; n < out.log.plays.length && checked < 8; n++) {
      const t = buildTrack(book, out.log, n, out.box.players as never);
      if (!t) continue;
      const f = Math.floor((t.pos[0].length / 2) * 0.5);
      if (t.holder[f] < 0) continue;
      sq.setTrack(t, [g.away, g.home], false, 7);
      sq.pose(f / t.rate);
      // Carried, the ball is well off the ground (yards), whatever the man is doing.
      expect(sq.ball.position.y, out.log.plays[n][7]).toBeGreaterThan(0.3);
      checked++;
    }
    expect(checked).toBeGreaterThan(3);
  });
});
