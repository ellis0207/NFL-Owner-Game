// The broadcast studio: a page for the dev server only (studio.html, never built
// into the game) that plays one game and shows any of its plays in the broadcast
// view, stopped at any moment, so the players' look and moves can be judged by
// eye and screenshotted. Query: home, away, row (a play-by-play row) or kind
// (pass, run, kickoff, punt, fg) to take the first such row from row on, t
// (seconds into the play, or snap, snap+1.5), night=1, q (high, standard, low),
// between=1 (the huddle and walk-up), play=1 (run it), cam=close&who=<index>
// (a close camera on one man), seed.
import * as THREE from "three";
import { SCHEDULE } from "../engine/league";
import { PLAY_FLAGS as F } from "../engine/playlog";
import { newGame } from "../engine/season";
import { simulateGame } from "../engine/sim";
import type { GameLog } from "../engine/types";
import { withBetween } from "../ui/anim/between";
import type { PlayBook, Track } from "../ui/anim/book";
import { buildTrack } from "../ui/anim/build";
import { BroadcastStage, type Quality } from "../ui/anim/broadcast/BroadcastStage";
import { broadcastSetting } from "../ui/anim/broadcast/setting";
import { hdModel } from "../ui/anim/Players3D";

const q = new URLSearchParams(location.search);
const info = document.getElementById("info")!;
const say = (s: string) => { info.textContent = s; };

declare global { interface Window { studio?: { at: (s: number) => void; ready: boolean; track: Track | null; rows: string[]; stage?: BroadcastStage } } }

async function main() {
  say("Playing a game…");
  const home = q.get("home") ?? "PIT", away = q.get("away") ?? "BAL";
  const seed = Number(q.get("seed") ?? 7);
  const state = newGame(home, "Studio", { capRules: "real" } as never, seed);
  const g = SCHEDULE.find((x) => x.type === "REG" && x.home === home) ?? SCHEDULE.find((x) => x.type === "REG")!;
  const game = { ...g, away, home, timeET: q.get("night") === "1" ? "20:20" : "13:00" };
  const { log, box } = simulateGame(state, game, away, home) as unknown as { log: GameLog; box: { players: never } };
  const book = (await (await fetch("anim/plays.json")).json()) as PlayBook;
  const model = await hdModel();
  if (!model) { say("The HD model didn't load."); return; }
  const kind = q.get("kind");
  const want = (n: number) => {
    const row = log.plays[n];
    if (row[8] & (F.note | F.story)) return false;
    if (!kind) return true;
    const text = row[7];
    return kind === "pass" ? / pass /.test(text) && !/incomplete/.test(text) : kind === "incomplete" ? /incomplete/.test(text)
      : kind === "run" ? row[3] !== 0 && !(row[8] & F.kick) && !/ pass |sacked|scramble|kneel/.test(text)
      : kind === "kickoff" ? row[3] === 0 : kind === "punt" ? / punts /.test(text) : kind === "fg" ? /field goal/.test(text) : kind === "sack" ? /sacked/.test(text) : true;
  };
  let n = Number(q.get("row") ?? 1);
  while (n < log.plays.length && !want(n)) n++;
  let track: Track | null = null;
  for (; n < log.plays.length && !track; n++) if (want(n)) { try { track = buildTrack(book, log, n, box?.players); } catch { track = null; } }
  n--;
  if (!track) { say("No play found."); return; }
  if (q.get("between") === "1") track = withBetween(track);
  const offense = log.plays[n][2];
  const teams: [string, string] = offense === 0 ? [away, home] : [home, away];
  const setting = broadcastSetting(state, game, home, away);
  if (!setting) { say("No setting."); return; }
  if (q.get("night") === "1") setting.night = true;
  const canvas = document.getElementById("view") as HTMLCanvasElement;
  const stage = new BroadcastStage(canvas, model, setting, (q.get("q") ?? "high") as Quality);
  stage.setTrack(track, teams, offense === 1, Number(q.get("pseed") ?? 12345));
  const los = track.ball[(track.snapAt ?? 0) * 3];
  stage.lines(los, null);
  if (q.get("cam") === "close") {
    const who = Number(q.get("who") ?? 0);
    const yaw = Number(q.get("yaw") ?? 0) * Math.PI / 180, dist = Number(q.get("dist") ?? 6), high = Number(q.get("high") ?? 1.6);
    stage.view = (cam, s) => {
      const f = Math.min(track!.pos[0].length / 2 - 1, Math.max(0, Math.round(s * track!.rate)));
      const x = track!.pos[who][f * 2] - 50, z = -track!.pos[who][f * 2 + 1];
      cam.fov = Number(q.get("fov") ?? 30);
      cam.position.set(x + Math.sin(yaw) * dist, high, z + Math.cos(yaw) * dist);
      return new THREE.Vector3(x, 0.95, z);
    };
  } else if (q.get("cam") === "low") {
    // A sideline camera at field level, for judging stances across the line.
    stage.view = (cam) => {
      const x = track!.ball[(track!.snapAt ?? 0) * 3] - 50;
      cam.fov = Number(q.get("fov") ?? 28);
      cam.position.set(x - 2, Number(q.get("high") ?? 2.2), 34);
      return new THREE.Vector3(x - 1, 0.8, 0);
    };
  }
  const tq = q.get("t") ?? "snap";
  const snap = (track.snapAt ?? 0) / track.rate;
  const t0 = tq.startsWith("snap") ? snap + Number(tq.slice(4) || 0) : Number(tq);
  const W = 1280, H = 720;
  const draw = (s: number) => stage.draw(s, W, H, 1);
  window.studio = { at: draw, ready: true, track, rows: log.plays.map((r) => r[7]), stage };
  const label = `#${n} ${log.plays[n][7].slice(0, 120)}\nplayers ${track.pos.length}, dur ${track.dur.toFixed(1)}s, snap ${snap.toFixed(2)}s`;
  if (q.get("play") === "1") {
    let s = 0, last = performance.now();
    const tick = (now: number) => {
      s = (s + (now - last) / 1000) % track!.dur; last = now;
      draw(s); say(`${label}\nt ${s.toFixed(2)}`);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } else { draw(t0); say(`${label}\nt ${t0.toFixed(2)}`); }
  if (q.get("hud") === "0") info.style.display = "none";
}

void main().catch((e) => say(String(e?.stack ?? e)));
