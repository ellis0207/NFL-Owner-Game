// Between plays, for the broadcast view: before the snap the offense huddles a
// few yards behind the ball while the defense gathers across from it, then both
// break and jog to the spots the play starts from and settle in their stances;
// after the whistle everyone still on his feet drifts back toward the ball.
// It only adds frames around a finished track (no dice, nothing about the play
// changes): `snapAt` tells the planner where the play proper begins.
import { ACT, type Track } from "./book";

/** Seconds in the huddle, the jogging pace to the line (yards a second), seconds set before the snap, seconds after. */
const HUDDLE = 1.1, PACE = 6, SET = 0.9, AFTER = 1.4;
const HALF_W = 160 / 6;

const ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

/** The track with the walk-up before it and the drift back after; kicks (no huddle on the broadcast) are left alone. */
export function withBetween(t: Track): Track {
  if (t.snapAt !== undefined || t.act.some((a) => a.includes(ACT.kick) || a.includes(ACT.longsnap))) return t;
  const n0 = t.pos[0].length / 2;
  const R = t.rate, d = t.dir;
  const bx = t.ball[0], by = Math.max(-HALF_W + 8, Math.min(HALF_W - 8, t.ball[1]));
  // Where each man starts: a ring for each huddle, officials a couple of yards off their spots.
  const offense = t.team.map((tm, i) => (tm === 0 ? i : -1)).filter((i) => i >= 0);
  const defense = t.team.map((tm, i) => (tm === 1 ? i : -1)).filter((i) => i >= 0);
  const start: [number, number][] = t.pos.map((p) => [p[0], p[1]]);
  offense.forEach((i, k) => {
    const a = (k / offense.length) * Math.PI * 2;
    start[i] = [bx - d * 8 + Math.cos(a) * 2.3, by + Math.sin(a) * 2.3];
  });
  defense.forEach((i, k) => {
    const a = (k / defense.length) * Math.PI * 2;
    start[i] = [bx + d * 6.5 + Math.cos(a) * 2.8, by + Math.sin(a) * 2.8];
  });
  t.team.forEach((tm, i) => { if (tm === 2) start[i] = [t.pos[i][0] - d * 2, t.pos[i][1]]; });
  const far = Math.max(...t.pos.map((p, i) => Math.hypot(p[0] - start[i][0], p[1] - start[i][1])));
  const walk = Math.max(1.2, far / PACE);
  const pre = Math.round((HUDDLE + walk + SET) * R);
  const post = Math.round(AFTER * R);
  const n = pre + n0 + post;

  const pos: Float32Array[] = [], dist: Float32Array[] = [], act: Uint8Array[] = [], face: Int8Array[] = [];
  const endBall = [t.ball[(n0 - 1) * 3], t.ball[(n0 - 1) * 3 + 1]];
  t.pos.forEach((p, i) => {
    const P = new Float32Array(n * 2), D = new Float32Array(n), A = new Uint8Array(n), F = new Int8Array(n);
    const [sx, sy] = start[i], ex = p[0], ey = p[1];
    const here = (Math.hypot(ex - sx, ey - sy) || 1);
    // Each man jogs at the same pace and gets there when he gets there; the far ones set last.
    const go = Math.round(HUDDLE * R), arrive = go + Math.max(10, Math.round((here / PACE) * R));
    // In the huddle he faces its middle; once set, the way his play has him facing (or straight ahead).
    const mid = t.team[i] === 0 ? [bx - d * 8, by] : [bx + d * 6.5, by];
    const inward = Math.round((Math.atan2(mid[1] - sy, mid[0] - sx) / (Math.PI / 4)) + 8) % 8;
    const ahead = t.face[i][0] >= 0 ? t.face[i][0] : (t.team[i] === 1 ? -d : d) > 0 ? 0 : 4;
    let run = 0;
    for (let f = 0; f < pre; f++) {
      const k = f < go ? 0 : ease((f - go) / Math.max(1, arrive - go));
      const x = sx + (ex - sx) * k, y = sy + (ey - sy) * k;
      if (f) run += Math.hypot(x - P[(f - 1) * 2], y - P[(f - 1) * 2 + 1]);
      P[f * 2] = x; P[f * 2 + 1] = y; D[f] = run;
      A[f] = f < go && t.team[i] !== 2 ? ACT.huddle : ACT.auto;
      F[f] = f < go && t.team[i] !== 2 ? inward : f >= arrive ? ahead : -1;
    }
    for (let f = 0; f < n0; f++) {
      P[(pre + f) * 2] = p[f * 2]; P[(pre + f) * 2 + 1] = p[f * 2 + 1];
      D[pre + f] = run + t.dist[i][f]; A[pre + f] = t.act[i][f]; F[pre + f] = t.face[i][f];
    }
    // After the whistle: a few steps back toward where the ball ended, at a walk; a man on the ground gets up first.
    const lx = p[(n0 - 1) * 2], ly = p[(n0 - 1) * 2 + 1], down = t.act[i][n0 - 1] === ACT.fall;
    const toward = Math.atan2(endBall[1] - ly, endBall[0] - lx), dd = Math.hypot(endBall[0] - lx, endBall[1] - ly);
    let tail = run + t.dist[i][n0 - 1];
    for (let f = 0; f < post; f++) {
      const g = pre + n0 + f;
      const step = down || dd < 4 || t.team[i] === 2 ? 0 : Math.min(dd - 4, 1.4 * ease(f / post) * AFTER) ;
      const x = lx + Math.cos(toward) * step, y = ly + Math.sin(toward) * step;
      tail += Math.hypot(x - P[(g - 1) * 2], y - P[(g - 1) * 2 + 1]);
      P[g * 2] = x; P[g * 2 + 1] = y; D[g] = tail; A[g] = ACT.auto; F[g] = -1;
    }
    pos.push(P); dist.push(D); act.push(A); face.push(F);
  });

  // The ball sits on its spot, waiting for the center; after the play it stays where it was.
  const ball = new Float32Array(n * 3), holder = new Int8Array(n);
  for (let f = 0; f < pre; f++) { ball[f * 3] = t.ball[0]; ball[f * 3 + 1] = t.ball[1]; ball[f * 3 + 2] = Math.min(0.15, t.ball[2]); holder[f] = -1; }
  ball.set(t.ball, pre * 3);
  holder.set(t.holder, pre);
  for (let f = 0; f < post; f++) {
    const g = pre + n0 + f;
    ball[g * 3] = t.ball[(n0 - 1) * 3]; ball[g * 3 + 1] = t.ball[(n0 - 1) * 3 + 1]; ball[g * 3 + 2] = t.ball[(n0 - 1) * 3 + 2];
    holder[g] = t.holder[n0 - 1];
  }
  return {
    ...t, pos, dist, act, face, ball, holder, dur: n / R, snapAt: pre, playEnd: pre + n0 - 1,
    named: t.named.map((m) => ({ ...m, from: m.from + pre, to: m.to + pre })),
    flag: t.flag ? [t.flag[0] + pre, t.flag[1], t.flag[2]] : null,
    caption: t.caption ? [t.caption[0] + pre, t.caption[1]] : null,
    tumble: t.tumble ? [t.tumble[0] + pre, t.tumble[1] + pre] : undefined,
  };
}

/**
 * Whether the broadcast shows the play again from the end zone: a touchdown, a takeaway, or a gain of twenty
 * yards or more (measured where the last man to hold the ball stood when it ended, so a deep incompletion isn't one).
 */
export function worthReplay(t: Track): boolean {
  if (t.snapAt === undefined || t.playEnd === undefined) return false;
  if (t.then) return true;
  let who = -1;
  for (let f = t.playEnd; f >= t.snapAt && who < 0; f--) who = t.holder[f];
  if (who < 0) return false;
  if (t.team[who] === 1) return true;
  if (t.team[who] !== 0) return false;
  return (t.pos[who][t.playEnd * 2] - t.ball[t.snapAt * 3]) * t.dir >= 20;
}

/** The moment a play turns, for the crowd and the graphics: which side it favors (0 the offense, 1 the defense), how much, when, and the man who made it. */
export interface Moment { side: 0 | 1 | null; size: number; at: number; hero: number }

/**
 * Reads the result the feed gives the play (its label: "Touchdown", "Interception", "Sack · loss of 7", "First
 * down · 12 yards", ...) against the track: a takeaway turns the moment the defense has the ball, anything else
 * shortly before the play ends.
 */
export function moment(t: Track, label: string): Moment {
  const frames = t.pos[0].length / 2;
  const start = t.snapAt ?? 0, end = t.playEnd ?? frames - 1;
  let took = -1, hero = -1;
  for (let f = start; f <= end; f++) {
    const h = t.holder[f];
    if (h < 0) continue;
    if (t.team[h] === 1 && took < 0) took = f;
    hero = h;
  }
  const late = Math.max(start, end - Math.round(t.rate * 0.6));
  const big = worthReplay(t);
  const by = (side: 0 | 1, size: number): Moment => ({ side, size, at: side === 1 && took >= 0 ? took : late, hero });
  if (took >= 0 && /Touchdown|Interception|Fumble|Turnover|Blocked/.test(label)) return by(1, 1);
  if (/Touchdown/.test(label)) return by(0, 1);
  if (/Interception|Fumble|Turnover|Blocked/.test(label)) return by(1, 1);
  if (/Safety/.test(label)) return by(1, 0.9);
  if (/^Sack/.test(label)) return by(1, 0.55);
  if (/No good/.test(label)) return by(1, 0.6);
  if (/Field goal/.test(label)) return by(0, 0.7);
  if (big) return by(0, 0.85);
  if (/^First down/.test(label)) return by(0, 0.5);
  return { side: null, size: 0, at: late, hero };
}
