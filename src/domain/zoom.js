// 섬 화면 배율(순수 계산): 칸 크기(px). 보통 폰은 예전 식 그대로, 펼친 폴드처럼 네모난 화면은 처음부터 넓게
export const ZOOM = [.5, .6, .7, .85, 1, 1.2];
export const shapeOf = (W, H) => W / H < 1.5 ? "sq" : "wide";   // 접은 화면·펼친 화면을 따로 기억
export const defaultZoom = (W, H) => shapeOf(W, H) === "sq" ? .6 : 1;
export const baseTS = (W, H) => Math.max(36, Math.round(Math.min(H / 12, W / 14) * 1.35));
// 자료는 내 둘레 16칸까지만 받으므로(worldStore.watchAround) 화면에 32칸 넘게 나오지 않게. 30px 아래는 이름을 못 읽음
const floorTS = (W, H) => Math.min(baseTS(W, H), Math.max(30, Math.ceil(Math.max(W, H) / 32)));
export const validZoom = (W, H, z) => ZOOM.includes(z) ? z : defaultZoom(W, H);
export const tsFor = (W, H, z) => Math.max(floorTS(W, H), Math.round(baseTS(W, H) * validZoom(W, H, z)));
// 실제로 크기가 달라지는 단계만
export function zoomSteps(W, H) {
  const out = [];
  for (const z of ZOOM) { const ts = tsFor(W, H, z); if (!out.length || out[out.length - 1].ts !== ts) out.push({ z, ts }); }
  return out;
}
export function zoomInfo(W, H, z) {
  const s = zoomSteps(W, H), i = s.findIndex(o => o.ts === tsFor(W, H, z));
  return { n: i + 1, of: s.length, wider: i > 0 ? s[i - 1].z : null, closer: i < s.length - 1 ? s[i + 1].z : null };
}
