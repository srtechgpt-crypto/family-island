// 버전 14 여러 개 줍기: 자리 맡기는 물건마다 따로 동시에, 가방 지급은 성공한 것만 모아 한 번.
// 응답을 못 받은 것(unsure)과 지급이 안 된 것(unpaid)은 연결되면 다시 확인한다. 껐다 켜면 입장 복구(main.js)가 이어받는다.
import { onConnection, isConnected } from "./fb.js";
import * as W from "./worldStore.js";
import * as P from "./playerStore.js";

const unsure = new Map(), unpaid = new Map(); let timer = null, running = false; const subs = new Set();
export const onLate = f => { subs.add(f); return () => subs.delete(f); };   // 나중에 들어온 물건 알림
export const waiting = () => unsure.size + unpaid.size;
const later = () => { if (!timer && waiting()) timer = setTimeout(() => { timer = null; retry(); }, 4000); };

// 가방에 넣기. 서버가 확정한 것만 복구 목록에서 지운다. 돌려주는 값 = 이번에 새로 들어온 claim
async function pay(claims) {
  if (!claims.length) return [];
  const r = await P.giveClaims(claims).catch(() => ({ ok: false }));
  if (!r.ok) { for (const c of claims) unpaid.set(c.id, c); later(); return null; }
  for (const c of claims) unpaid.delete(c.id);
  for (const id of [...r.paid, ...r.had]) if (id.startsWith("g_")) W.dropMine(id);
  return claims.filter(c => r.paid.includes(c.id));
}
// list: [{ kind: "c"(하루)|"g"(30분), zone, id, key?, item, qty }] → { got, first(먼저 가져감), fresh(새로 남), wait(나중에 들어옴) }
export async function takeMany(list) {
  const rs = await Promise.all(list.map(o => (o.kind === "g" ? W.claimGather(o, o.item, o.qty) : W.claim(o.zone, o.id, o.item, o.qty)).catch(() => ({ ok: false, reason: "실패" }))));
  const claims = []; let first = 0, fresh = 0, wait = 0;
  for (const r of rs) {
    if (r.ok) claims.push(r.claim);
    else if (r.look) { unsure.set(r.look.id, r.look); wait++; }
    else if (r.reason === "먼저") first++; else if (r.reason === "새회차") fresh++;
  }
  if (wait) later();
  const got = await pay(claims);
  return { got: got || [], first, fresh, wait: wait + (got ? 0 : claims.length) };
}
export async function retry() {
  if (running || !waiting() || !isConnected()) return later();
  running = true;
  try {
    for (const l of [...unsure.values()]) { let c; try { c = await W.lookClaim(l); } catch { continue; }
      // 다시 연결된 직후에는 폰의 옛 값(없음)이 올 수 있어, 없다는 답은 두 번 받아야 지운다
      if (!c && !l.miss) { l.miss = 1; continue; }
      unsure.delete(l.id); if (c) unpaid.set(c.id, c); }
    const got = await pay([...unpaid.values()]);
    if (got && got.length) for (const f of subs) f(got);
  } finally { running = false; later(); }
}
onConnection(ok => { if (ok) retry(); });
