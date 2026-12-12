import { useEffect, useRef } from "react";
import type { Track } from "./book";
import type { Model3D } from "./Players3D";
import { BroadcastStage, type Setting } from "./broadcast/BroadcastStage";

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
}

/**
 * The broadcast view of the field: the play in 3D in the home club's building, from the press box. Names ride
 * over the men on the ball, as on the field view; the call on a flag or a kick shows over the top.
 */
export function BroadcastField({ model, setting, teams, offenseHome, track, ball, toGain, playing, speed, onEnd, onFail }: Props) {
  const gl = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const stage = useRef<BroadcastStage | null>(null);
  const done = useRef(onEnd);
  done.current = onEnd;
  const fail = useRef(onFail);
  fail.current = onFail;
  const rate = useRef(speed);
  rate.current = speed;
  const key = `${setting.home}|${setting.away}|${setting.night}|${setting.roof}`;
  useEffect(() => {
    if (!gl.current) return;
    try { stage.current = new BroadcastStage(gl.current, model, setting); } catch (e) {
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
    const draw = (sec: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = glc.clientWidth, h = glc.clientHeight;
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
    };
    if (playing && track) {
      let raf = 0, last = performance.now(), s = 0, ended = false;
      const tick = (now: number) => {
        s += Math.min(0.1, (now - last) / 1000) * rate.current;
        last = now;
        draw(Math.min(track.dur, s));
        if (s >= track.dur) { if (!ended) { ended = true; done.current(); } return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }
    const paint = () => draw(0);
    paint();
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(paint);
    watch?.observe(glc);
    return () => watch?.disconnect();
  }, [model, key, teams[0], teams[1], offenseHome, track, ball, toGain, playing]);

  return (
    <div className="broadcast">
      <canvas ref={gl} className="broadcast-gl" aria-label="The play, as seen from the press box" role="img" />
      <canvas ref={over} className="broadcast-over" aria-hidden="true" />
    </div>
  );
}
