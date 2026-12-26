// 버전 13 배경음악·효과음: 직접 지은 곡(3박자 16마디)을 웹 오디오로 연주. 소리 끄기는 캠프 노래와 같은 단추를 쓴다.
// 캠프에서 가족 노래를 부르는 동안과 화면이 가려진 동안에는 쉰다.
import * as SP from "./songPlayer.js";
const MEL = [[71, 1], [74, 1], [79, 1], [78, 1.5], [76, .5], [74, 1], [76, 1], [79, 1], [84, 1], [83, 2], [0, 1], [81, 1], [78, 1], [74, 1], [79, 1.5], [78, .5], [76, 1], [74, 1], [72, 1], [69, 1], [74, 3],
  [71, 1], [74, 1], [79, 1], [81, 1.5], [83, .5], [79, 1], [76, 1], [72, 1], [76, 1], [74, 2], [71, 1], [72, 1], [76, 1], [81, 1], [79, 1], [78, 1], [81, 1], [79, 3], [0, 3]];
const CH = { G: [43, 59, 62], D: [50, 57, 66], C: [48, 60, 64], Em: [52, 59, 67], Am: [45, 60, 64] };
const BARS = ["G", "D", "C", "G", "D", "Em", "D", "D", "G", "Em", "C", "G", "Am", "D", "G", "G"];
const LOOP = 48;   // 박
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SONG = (() => { const out = []; let b = 0; for (const [m, d] of MEL) { if (m) out.push({ b, m, d, v: .10, k: "bell" }); b += d; }
  BARS.forEach((c, i) => { const [r, x, y] = CH[c]; out.push({ b: i * 3, m: r, d: 2.6, v: .10, k: "bass" }); for (const q of [1, 2]) { out.push({ b: i * 3 + q, m: x, d: .8, v: .035, k: "pluck" }, { b: i * 3 + q, m: y, d: .8, v: .035, k: "pluck" }); } });
  return out.sort((a, c) => a.b - c.b); })();
export const songBeats = () => ({ loop: LOOP, melody: MEL.reduce((a, [, d]) => a + d, 0), bars: BARS.length * 3 });

let out = null, timer = null, mode = "island", nextBeat = 0, baseAt = 0, idx = 0;
const BPM = { island: 96, rush: 150 };
function bus() { const a = SP.audio(); if (!a) return null; if (!out || out.context !== a.ac) { out = a.ac.createGain(); out.gain.value = 1; out.connect(a.master); } return a.ac; }
function tone(ac, k, f, at, dur, v, dest) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = k === "bass" ? "sine" : k === "bell" ? "triangle" : "sine"; o.frequency.value = f;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + (k === "bass" ? .03 : .008)); g.gain.exponentialRampToValueAtTime(.0008, at + dur);
  o.connect(g).connect(dest); o.start(at); o.stop(at + dur + .02);
  if (k === "bell") { const o2 = ac.createOscillator(), g2 = ac.createGain(); o2.frequency.value = f * 3; g2.gain.setValueAtTime(v * .22, at); g2.gain.exponentialRampToValueAtTime(.0005, at + .35); o2.connect(g2).connect(dest); o2.start(at); o2.stop(at + .4); }
}
function pump() {
  if (!SP.audioReady() || SP.isMuted() || SP.songPlayingId() || document.hidden) { baseAt = 0; if (out) out.gain.value = 0; return; }
  const ac = bus(); if (!ac) return;
  const spb = 60 / BPM[mode], now = ac.currentTime;
  if (!baseAt) { baseAt = now + .15; idx = 0; nextBeat = 0; out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(1, now); }
  for (let n = 0; n < 200; n++) {
    const e = SONG[idx], at = baseAt + (nextBeat + e.b) * spb;
    if (at > now + .6) break;
    if (at > now - .05) tone(ac, e.k, hz(e.m + (mode === "rush" ? 2 : 0)), Math.max(now, at), Math.max(.25, e.d * spb * (e.k === "bell" ? 1.3 : 1)), e.v * (e.k === "bell" ? 1 : .9), out);
    if (++idx >= SONG.length) { idx = 0; nextBeat += LOOP; }
  }
}
export function startBgm() { if (!timer) timer = setInterval(pump, 200); }
export function setBgm(m) { if (mode !== m) { mode = m; if (out) { const t = out.context.currentTime; out.gain.setValueAtTime(0, t); } baseAt = 0; const old = out; out = null; setTimeout(() => { try { old && old.disconnect(); } catch { /* 이미 끊김 */ } }, 60); } }

// 효과음: [주파수, 시작(초), 길이, 세기, 파형, 끝 주파수]
const FX = {
  step: [[190, 0, .05, .035, "triangle", 90]], pick: [[660, 0, .09, .12, "triangle", 880], [990, .07, .12, .1, "triangle"]], shake: [[260, 0, .06, .06, "sawtooth", 180], [240, .08, .06, .05, "sawtooth", 160]],
  roll: [[150, 0, .25, .12, "triangle", 260]], pop: [[520, 0, .08, .14, "sine", 780]], hook: [[700, 0, .07, .14, "square", 1050]], zap: [[320, 0, .3, .12, "sawtooth", 70]],
  bank: [[784, 0, .1, .12, "triangle"], [988, .08, .1, .12, "triangle"], [1319, .16, .2, .12, "triangle"]], splash: [[420, 0, .22, .09, "sine", 120]],
  fanfare: [[523, 0, .16, .13, "triangle"], [659, .13, .16, .13, "triangle"], [784, .26, .16, .13, "triangle"], [1047, .4, .5, .15, "triangle"]], tick: [[880, 0, .06, .1, "sine"]],
  bell0: [[523, 0, .55, .2, "sine"], [1046, 0, .3, .06, "sine"]], bell1: [[659, 0, .55, .2, "sine"], [1318, 0, .3, .06, "sine"]], bell2: [[784, 0, .55, .2, "sine"], [1568, 0, .3, .06, "sine"]], bell3: [[1047, 0, .55, .18, "sine"], [2094, 0, .3, .05, "sine"]],
  giggle: [[880, 0, .06, .07, "triangle", 1100], [880, .1, .06, .07, "triangle", 1100], [990, .2, .08, .07, "triangle", 1250]], found: [[660, 0, .1, .13, "triangle"], [880, .09, .1, .13, "triangle"], [1320, .18, .22, .13, "triangle"]],
};
export function sfx(name) {
  if (!SP.audioReady() || SP.isMuted()) return; const a = SP.audio(); if (!a) return;
  for (const [f, t, d, v, type, to] of FX[name] || []) { const at = a.ac.currentTime + t, o = a.ac.createOscillator(), g = a.ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + d); g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(.0008, at + d); o.connect(g).connect(a.master); o.start(at); o.stop(at + d + .02); }
}
