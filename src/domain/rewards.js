import { addItems } from "./inventory.js";
import { pruneGatherApplied, RECOVER_MS } from './gather.js';
import { roundOf } from './rounds.js';

const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const id = value => typeof value === "string" && value.length > 0;
const validPlayer = player => record(player) && record(player.inv) && record(player.applied)
  && Number.isSafeInteger(player.rev) && player.rev >= 0;
const validClaim = claim => record(claim) && id(claim.id) && id(claim.by) && id(claim.item)
  && Number.isSafeInteger(claim.qty) && claim.qty >= 0 && Number.isSafeInteger(claim.at);
const received = (player, claimId) => Object.hasOwn(player.applied, claimId)
  && (player.applied[claimId] === true || (claimId.startsWith('g_') && Number.isSafeInteger(player.applied[claimId]) && player.applied[claimId] >= 0));

// v14: 하루 줍기(c_회차_…)는 최근 14회차만 지급(입장 복구가 보는 범위), 20회차보다 오래된 표시는 지급할 때 정리.
// 두 기준 모두 id 속 회차로 비교하므로 표시를 지운 것이 다시 지급되는 일은 없다
const DAY = 86400000, PAY_DAYS = 14, KEEP_DAYS = 20;
const roundIn = claimId => { const m = /^c_([0-9]{8})_/.exec(claimId); return m ? m[1] : null; };
const pruneDaily = (applied, nowMs) => {
  if (nowMs < KEEP_DAYS * DAY) return applied;
  const min = roundOf(nowMs - KEEP_DAYS * DAY);
  return Object.fromEntries(Object.entries(applied).filter(([k]) => { const r = roundIn(k); return !r || r >= min; }));
};

export function applyClaim(player, claim, memberId, nowMs = claim?.at) {
  if (!validPlayer(player) || !record(claim) || !id(claim.id) || !id(memberId)) {
    return { ok: false, reason: "잘못된 보상" };
  }
  if (claim.by !== memberId) return { ok: false, reason: "주인 아님" };
  // 재전송은 수량/시간 등 나머지 본문을 다시 처리하지 않는다.
  if (received(player, claim.id)) return { ok: true, player, changed: false };
  if (!Number.isSafeInteger(claim.qty) || claim.qty < 0) return { ok: false, reason: "잘못된 수량" };
  if (!validClaim(claim)) return { ok: false, reason: "잘못된 보상" };
  if (!Number.isSafeInteger(nowMs) || nowMs < claim.at) return { ok: false, reason: "잘못된 지급 시각" };
  if (claim.id.startsWith('g_') && nowMs - claim.at > RECOVER_MS) return { ok: false, reason: '복구 기간이 지났어요' };
  const round = roundIn(claim.id);
  if (round && nowMs >= PAY_DAYS * DAY && round < roundOf(nowMs - PAY_DAYS * DAY)) return { ok: false, reason: '복구 기간이 지났어요' };
  if (!Number.isSafeInteger(player.rev + 1)) return { ok: false, reason: "잘못된 플레이어" };
  const added = addItems(player.inv, { [claim.item]: claim.qty });
  if (!added.ok) return added;
  let applied;
  try { applied = pruneDaily(pruneGatherApplied(player.applied, nowMs), nowMs); }
  catch { return { ok: false, reason: '잘못된 지급 목록' }; }
  if (claim.id.startsWith('g_') && !/^g_h[1-9][0-9]{7}_z[0-9]+_[0-9]+_[A-Za-z0-9_-]+$/.test(claim.id)) return { ok: false, reason: '잘못된 채집 ID' };
  return {
    ok: true,
    player: { ...player, inv: added.inv, applied: { ...applied, [claim.id]: claim.id.startsWith('g_') ? claim.at : true }, rev: player.rev + 1 },
    changed: true,
  };
}

// v14 여러 개를 한 번에 지급: 하나가 실패해도 나머지는 지급, rev는 한 번만 올린다. paid=이번에 지급, had=이미 받음, bad=지급 못 함
export function applyClaims(player, claims, memberId, nowMs) {
  if (!validPlayer(player) || !Array.isArray(claims) || !id(memberId)) return { ok: false, reason: "잘못된 보상" };
  let cur = player; const paid = [], had = [], bad = [], seen = new Set();
  for (const c of claims) {
    if (!record(c) || !id(c.id)) { bad.push({ id: null, reason: "잘못된 보상" }); continue; }
    if (seen.has(c.id)) continue; seen.add(c.id);
    const r = applyClaim(cur, c, memberId, nowMs);
    if (!r.ok) bad.push({ id: c.id, reason: r.reason }); else if (!r.changed) had.push(c.id); else { paid.push(c.id); cur = r.player; }
  }
  if (!paid.length) return { ok: true, player, changed: false, paid, had, bad };
  return { ok: true, player: { ...cur, rev: player.rev + 1 }, changed: true, paid, had, bad };
}

export function pendingClaims(claims, player, memberId) {
  if (!Array.isArray(claims) || !validPlayer(player) || !id(memberId) || !claims.every(validClaim)) {
    throw new TypeError("잘못된 보상 목록");
  }
  return claims.filter(claim => claim.by === memberId && !received(player, claim.id)).map(claim => ({ ...claim }));
}
