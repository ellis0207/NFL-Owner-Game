import { useEffect, useMemo, useRef } from "react";
import { moment, withBetween, worthReplay } from "./between";
import type { Track } from "./book";
import type { Model3D } from "./Players3D";
import { BroadcastStage, type Quality, type Setting } from "./broadcast/BroadcastStage";

interface Props {
  model: Model3D;
  setting: Setting;
  /** The club that snaps or kicks the ball and the club across from it, and whether the first is the home team. */
  teams: [string, string];
  offenseHome: boolean;
  /** The play to show (both teams lined up for it, or acted out), or nothing: the field with the ball on its spot. */
  track: Track | null;
  ball: number | null;
  /** The line to gain for the snap on screen, as a field position (null on a kick). */
  toGain: number | null;
  playing: boolean;
  speed: number;
  onEnd: () => void;
  /** Called when the 3D stage can't be built on this device, with the reason. */
  onFail?: (why: string) => void;
  quality?: Quality;
  /** What the broadcast graphics say about the snap on screen: the down and distance, where the ball is, and the feed's word on how the play ended. */
  info?: { situation: string | null; spot: string; late: boolean; result: string };
}

/** A label's headline: "First down · 12 yards" shows as FIRST DOWN. */
const headline = (label: string) => label.split(" · ")[0].toUpperCase();

/**
 * The broadcast view of the field: the play in 3D in the home club's building, from the press box. Names ride
 * over the men on the ball, as on the field view; the call on a flag or a kick shows over the top.
 */
export function BroadcastField({ model, setting, teams, offenseHome, track: play, ball, toGain, playing, speed, onEnd, onFail, quality = "high", info }: Props) {
  // The play with the huddle and the walk to the line before it, and the drift back after the whistle.
  const track = useMemo(() => (play ? withBetween(play) : null), [play]);
  const gl = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const stage = useRef<BroadcastStage | null>(null);
  const done = useRef(onEnd);
  done.current = onEnd;
  const fail = useRef(onFail);
  fail.current = onFail;
  const rate = useRef(speed);
  rate.current = speed;
  const key = `${setting.home}|${setting.away}|${setting.night}|${setting.roof}|${setting.precip}|${quality}`;
  useEffect(() => {
    if (!gl.current) return;
    try { stage.current = new BroadcastStage(gl.current, model, setting, quality); } catch (e) {
      stage.current = null;
      fail.current?.(e instanceof Error ? e.message : String(e));
    }
    return () => { stage.current?.dispose(); stage.current = null; };
  }, [model, key]);

  useEffect(() => {
    const st = stage.current, canvas = over.current, glc = gl.current;
    if (!st || !canvas || !glc) return;
    const g = canvas.getContext("2d")!;
    st.lines(toGain !== null ? ball : null, toGain);
    if (track) st.setTrack(track, teams, offenseHome, Math.round(track.dur * 977 + track.pos.length * 31 + track.pos[0][0] * 13));
    else st.rest(ball);
    const frames = track ? track.pos[0].length / 2 : 1;
    const offC = offenseHome ? setting.homeColors : setting.awayColors, defC = offenseHome ? setting.awayColors : setting.homeColors;
    const mo = track && info?.result ? moment(track, info.result) : null;
    // The crowd: murmuring between plays, the defense's fans up on a late down, and the side the play went for
    // on its feet (jumping, on a big one) from the moment it turned.
    const moodAt = (f: number): [number, number] => {
      let off = 0.12, def = 0.12;
      if (track?.snapAt !== undefined && f < track.snapAt && info?.late) def = 0.3 + 0.35 * Math.min(1, f / track.snapAt);
      if (track && mo && mo.side !== null && f >= mo.at) {
        const k = Math.min(1, (f - mo.at) / (track.rate * 0.5)) * mo.size;
        if (mo.side === 0) { off = Math.max(off, k); def = 0.04; } else { def = Math.max(def, k); off = 0.04; }
      }
      return offenseHome ? [off, def] : [def, off];
    };
    let inReplay = false;
    const draw = (sec: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = glc.clientWidth, h = glc.clientHeight;
      const [hm, am] = moodAt(track ? Math.round(sec * track.rate) : 0);
      st.crowd(hm, am, performance.now() / 1000);
      st.draw(sec, w, h, dpr);
      const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      if (!track) return;
      const f = Math.min(frames - 1, Math.round(sec * track.rate));
      g.textAlign = "center"; g.lineJoin = "round";
      g.font = "700 13px system-ui, sans-serif";
      const placed: [number, number, number][] = [];
      track.pos.forEach((_, i) => {
        const slot = track.slot[i];
        if (!slot?.name || !track.named.some((n) => n.who === i && f >= n.from && f <= n.to)) return;
        const at = st.headOnScreen(i, w, h);
        if (!at) return;
        const text = `${slot.number ?? ""} ${slot.name}`.trim();
        const tw = g.measureText(text).width;
        let [x, y] = at;
        y -= 8;
        while (placed.some(([px, py, pw]) => Math.abs(px - x) < (tw + pw) / 2 + 2 && Math.abs(py - y) < 14)) y += 15;
        placed.push([x, y, tw]);
        g.lineWidth = 3; g.strokeStyle = "rgb(0 0 0 / 0.75)"; g.fillStyle = "#ffe680";
        g.strokeText(text, x, y); g.fillText(text, x, y);
      });
      if (track.caption && f >= track.caption[0]) {
        const text = track.caption[1];
        const tw = g.measureText(text).width + 20, cx = w / 2;
        g.fillStyle = "#ffd400";
        g.beginPath(); g.roundRect(cx - tw / 2, 8, tw, 24, 5); g.fill();
        g.fillStyle = "#1a1a1a"; g.textBaseline = "middle";
        g.fillText(text, cx, 20.5);
        g.textBaseline = "alphabetic";
      }
      graphics(f, w, h);
    };
    // The broadcast's own graphics: the down and distance as the teams come to the line, the result as the play
    // ends, and on a replay the man who made it.
    const graphics = (f: number, w: number, h: number) => {
      if (!track || !info) return;
      const R = track.rate;
      g.save();
      g.textBaseline = "middle";
      if (info.situation && track.snapAt !== undefined && f < track.snapAt && f > R * 0.3) {
        const k = Math.min(1, (f - R * 0.3) / (R * 0.3), (track.snapAt - f) / (R * 0.3));
        g.globalAlpha = k;
        const main = info.situation.toUpperCase(), sub = info.spot;
        g.font = "800 16px system-ui, sans-serif";
        const mw = g.measureText(main).width;
        g.font = "600 12px system-ui, sans-serif";
        const sw = sub ? g.measureText(sub).width + 18 : 0;
        const bw = 58 + mw + 24 + sw, x = (w - bw) / 2 + (1 - k) * 30, y = h - 46;
        g.fillStyle = "rgb(12 14 20 / 0.88)"; g.beginPath(); g.roundRect(x, y, bw, 32, 4); g.fill();
        g.fillStyle = offC[0]; g.beginPath(); g.roundRect(x, y, 52, 32, [4, 0, 0, 4]); g.fill();
        g.fillStyle = offC[1]; g.fillRect(x + 50, y, 3, 32);
        g.textAlign = "center"; g.font = "800 13px system-ui, sans-serif";
        g.fillStyle = "#fff"; g.lineWidth = 3; g.strokeStyle = "rgb(0 0 0 / 0.5)";
        g.strokeText(teams[0], x + 26, y + 16.5); g.fillText(teams[0], x + 26, y + 16.5);
        g.textAlign = "left"; g.font = "800 16px system-ui, sans-serif"; g.fillStyle = "#ffd400";
        g.fillText(main, x + 66, y + 16.5);
        if (sub) { g.font = "600 12px system-ui, sans-serif"; g.fillStyle = "#d8dde6"; g.fillText(sub, x + 66 + mw + 18, y + 16.5); }
      }
      const shown = mo && mo.side !== null && mo.size >= 0.5;
      const after = track.playEnd !== undefined ? track.playEnd + R * 0.15 : frames - R * 0.9;
      if (shown && !inReplay && f >= after) {
        const k = Math.min(1, (f - after) / (R * 0.25));
        const c = mo!.side === 0 ? offC : defC;
        const text = headline(info.result);
        g.font = "italic 900 30px system-ui, sans-serif";
        const tw = g.measureText(text).width + 60, cy = h * 0.3;
        g.translate(w / 2, cy); g.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); g.globalAlpha = k;
        g.beginPath(); g.moveTo(-tw / 2 + 14, -24); g.lineTo(tw / 2 + 14, -24); g.lineTo(tw / 2 - 14, 24); g.lineTo(-tw / 2 - 14, 24); g.closePath();
        g.fillStyle = c[0]; g.fill(); g.lineWidth = 4; g.strokeStyle = c[1]; g.stroke();
        g.textAlign = "center"; g.fillStyle = "#fff"; g.lineWidth = 4; g.strokeStyle = "rgb(0 0 0 / 0.55)";
        g.strokeText(text, 0, 2); g.fillText(text, 0, 2);
        g.setTransform(dpr(), 0, 0, dpr(), 0, 0);
      }
      const who = mo && mo.hero >= 0 ? track.slot[mo.hero] : null;
      if (inReplay && who?.name && mo!.size >= 0.8) {
        const c = track.team[mo!.hero] === 0 ? offC : defC;
        const line1 = `${who.number ?? ""} ${who.name}`.trim().toUpperCase(), line2 = info.result;
        g.globalAlpha = 1; g.textAlign = "left";
        g.font = "800 17px system-ui, sans-serif";
        const w1 = g.measureText(line1).width;
        g.font = "600 12px system-ui, sans-serif";
        const bw = Math.max(w1, g.measureText(line2).width) + 34, x = 10, y = h - 92;
        g.fillStyle = "rgb(12 14 20 / 0.9)"; g.beginPath(); g.roundRect(x, y, bw, 50, 4); g.fill();
        g.fillStyle = c[0]; g.fillRect(x, y, 8, 50);
        g.fillStyle = "#fff"; g.font = "800 17px system-ui, sans-serif"; g.fillText(line1, x + 20, y + 17);
        g.fillStyle = "#c9d1dc"; g.font = "600 12px system-ui, sans-serif"; g.fillText(line2, x + 20, y + 36);
      }
      g.restore();
    };
    const dpr = () => window.devicePixelRatio || 1;
    if (playing && track) {
      // A big play is shown again from the end zone, slowed down, between two wipes in the offense's colors.
      const replay = worthReplay(track);
      const from = Math.max(0, ((track.snapAt ?? 0) - 10) / track.rate), to = ((track.playEnd ?? 0) + 6) / track.rate;
      const colors = offenseHome ? setting.homeColors : setting.awayColors;
      const wipe = (k: number) => {
        // A slanted band that sweeps across the screen, covering all of it at k = 0.5, when the cut happens.
        const w = glc.clientWidth, h = glc.clientHeight, x = k * w * 2.7;
        g.save();
        g.beginPath(); g.moveTo(x - w * 1.2, 0); g.lineTo(x, 0); g.lineTo(x - w * 0.25, h); g.lineTo(x - w * 1.45, h); g.closePath();
        g.fillStyle = colors[0]; g.fill();
        g.lineWidth = 6; g.strokeStyle = colors[1]; g.stroke();
        g.restore();
      };
      const tag = () => {
        g.save();
        g.font = "800 13px system-ui, sans-serif"; g.textBaseline = "middle"; g.textAlign = "left";
        g.fillStyle = "rgb(10 10 14 / 0.85)"; g.beginPath(); g.roundRect(10, glc.clientHeight - 34, 84, 24, 4); g.fill();
        g.fillStyle = colors[0]; g.fillRect(10, glc.clientHeight - 34, 6, 24);
        g.fillStyle = "#fff"; g.fillText("REPLAY", 24, glc.clientHeight - 21.5);
        g.restore();
      };
      const WIPE = 0.45, SLOW = 0.6;
      let raf = 0, last = performance.now(), s = 0, r = -1, ended = false;
      const finish = () => { st.replay = false; inReplay = false; if (!ended) { ended = true; done.current(); } };
      const tick = (now: number) => {
        const dt = Math.min(0.1, (now - last) / 1000) * rate.current;
        last = now;
        if (r < 0) {
          s += dt;
          draw(Math.min(track.dur, s));
          if (s >= track.dur) {
            if (!replay) return finish();
            r = 0;
          }
          if (s > track.dur - WIPE && replay) wipe(Math.min(1, (s - (track.dur - WIPE)) / WIPE) * 0.5);
        } else {
          r += dt;
          const len = (to - from) / SLOW;
          st.replay = r < len;
          inReplay = r < len;
          draw(Math.min(to, from + r * SLOW));
          if (r < len) tag();
          if (r < WIPE / 2) wipe(0.5 + r / WIPE);
          else if (r > len - WIPE / 2) wipe(Math.min(1, (r - (len - WIPE / 2)) / WIPE));
          if (r >= len + WIPE / 2) { draw(track.dur); return finish(); }
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => { cancelAnimationFrame(raf); st.replay = false; };
    }
    const paint = () => draw(0);
    paint();
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(paint);
    watch?.observe(glc);
    return () => watch?.disconnect();
  }, [model, key, teams[0], teams[1], offenseHome, track, ball, toGain, playing, info?.situation, info?.result]);

  return (
    <div className="broadcast">
      <canvas ref={gl} className="broadcast-gl" aria-label="The play, as seen from the press box" role="img" />
      <canvas ref={over} className="broadcast-over" aria-hidden="true" />
    </div>
  );
}
