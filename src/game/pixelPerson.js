// 버전 13 도트 사람: 기존 캐릭터(머리·옷·표현 모두)를 작은 칸에 그린 뒤 가장자리를 또렷하게 하고 테두리를 둘러 배경과 같은 도트 그림체로 만든다.
import { drawCharacter, drawOverhead } from "./character.js";
const CW = 76, CH = 88, FX = 38, FY = 76, PS = 40;   // 칸 크기, 발 자리, 그 안의 키
// 부드럽게 그린 그림 → 도트: 반투명 가장자리를 없애고 색을 묶고 어두운 테두리를 두름
export function pixelize(g, w, h, line = [58, 40, 44]) {
  const im = g.getImageData(0, 0, w, h), d = im.data, on = new Uint8Array(w * h);
  for (let i = 0; i < on.length; i++) { const a = d[i * 4 + 3]; if (a > 110) { on[i] = 1; for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.min(255, Math.round(d[i * 4 + k] / 12) * 12); d[i * 4 + 3] = 255; } else d[i * 4 + 3] = 0; }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (on[i] || !(on[i - 1] || on[i + 1] || on[i - w] || on[i + w])) continue; for (let k = 0; k < 3; k++) d[i * 4 + k] = line[k]; d[i * 4 + 3] = 255; }
  return im;
}
const work = document.createElement("canvas"); work.width = CW; work.height = CH;
const wg = work.getContext("2d", { willReadFrequently: true });
const cache = new Map();

function make(look, pal, dir, walk, moving, emote, scarf) {
  wg.clearRect(0, 0, CW, CH);
  const { headTop } = drawCharacter(wg, look, pal, FX, FY, PS, dir, walk, moving, emote, { plain: true, scarf });
  const im = pixelize(wg, CW, CH);
  const c = document.createElement("canvas"); c.width = CW; c.height = CH; c.getContext("2d").putImageData(im, 0, 0);
  return { c, top: headTop };
}
export function drawPixelPerson(g, look, pal, x, y, s, dir, walk, moving, emote, scarf) {
  // 걸음은 8장, 표현은 1초 12장으로 끊어 도트 움직임으로
  const f = moving ? Math.floor(((walk * 8) % (Math.PI * 2)) / (Math.PI * 2) * 8) : 0, w = f * Math.PI * 2 / 8 / 8;
  const et = emote ? Math.floor((emote.t || 0) * 12) / 12 : 0, e = emote ? { ...emote, t: et } : null;
  const key = JSON.stringify(look) + dir + (moving ? "w" + f : "s") + (e ? e.kind + et + (e.bite ? "b" : "") + (e.dir ?? "") : "") + (scarf || "");
  let r = cache.get(key);
  if (!r) { if (cache.size > 260) cache.clear(); r = make(look, pal, dir, w, moving, e, scarf); cache.set(key, r); }
  const k = s / PS;
  g.fillStyle = "rgba(20,30,50,.2)"; g.beginPath(); g.ellipse(x, y, s * .24, s * .07, 0, 0, 7); g.fill();
  const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
  g.drawImage(r.c, Math.round(x - FX * k), Math.round(y - FY * k), Math.round(CW * k), Math.round(CH * k)); g.imageSmoothingEnabled = sm;
  const headTop = y + (r.top - FY) * k;
  if (emote && emote.kind !== "fishing") drawOverhead(g, emote.kind, x, headTop, s, emote.p, emote.t || 0);
  return { headTop };
}
