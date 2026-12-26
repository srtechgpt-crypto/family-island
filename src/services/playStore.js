// 버전 13 저장: 놀이 기록 play/w{주}/{놀이}/{mid} = {wk, score, at}(본인 최고 점수만), 손님 선물
import { db, ref, get, onValue, runTransaction, fpath, serverNow, serverTimestamp } from "./fb.js";
import { state } from "../state.js";
import { kstWeek, weekKey } from "../domain/decor.js";
import { bestNext, pendingMerge } from "../domain/fishrush.js";
import { payGuest } from "../domain/guest.js";
import { decorTx } from "./playerStore.js";

let wkNow = null, un = null, rows = {}, st = "wait"; const subs = new Set();
const tell = () => { for (const f of subs) f(); };
export const onPlay = f => { subs.add(f); return () => subs.delete(f); };
// 이번 주 기록 보기. 주가 바뀌면 새 주로 갈아탄다(retry: 읽기 실패 뒤 다시)
export function watchPlay(retry = false) {
  const wk = kstWeek(serverNow()); if (wk === wkNow && !(retry && st === "err")) return;
  if (un) un(); wkNow = wk; rows = {}; st = "wait"; tell();
  un = onValue(ref(db, fpath(state.fid, "play", weekKey(wk), "fish")), s => { rows = s.val() || {}; st = "ok"; tell(); }, () => { st = "err"; tell(); });
}
export const weekRows = () => rows;
export const weekState = () => st;   // wait 읽는 중 · ok · err 못 읽음

// 못 보낸 점수는 폰에 적어 두고, 다시 연결되거나 게임을 다시 켜면 저절로 보낸다
const pKey = () => `familyIsland.rush.${state.fid}.${state.mid}`;
const readP = () => { try { return JSON.parse(localStorage.getItem(pKey())); } catch { return null; } };
const writeP = v => { try { v ? localStorage.setItem(pKey(), JSON.stringify(v)) : localStorage.removeItem(pKey()); } catch { /* 폰 저장이 막혀 있으면 이번 접속 동안만 */ } };
// 더 높은 점수만 남고, 두 폰에서 동시에 내도 낮은 점수가 덮지 못한다(트랜잭션 + 규칙). 같은 점수를 두 번 보내도 안전
export async function submitScore(score) {
  watchPlay();
  const wk = kstWeek(serverNow()), p = pendingMerge(readP(), score, wk); writeP(p);
  if (!p) return { best: false, rows };
  let up = false;
  const res = await runTransaction(ref(db, fpath(state.fid, "play", weekKey(wk), "fish", state.mid)), cur => { const n = bestNext(cur, p.score, wk, serverTimestamp()); up = !!n; return n || undefined; }, { applyLocally: false });
  if (up && !res.committed) throw new Error("저장 실패");
  const now = readP(); if (now && now.wk === wk && now.score <= p.score) writeP(null);   // 그사이 더 높은 점수가 적혔으면 남겨 둠
  return { best: up, rows: (await get(ref(db, fpath(state.fid, "play", weekKey(wk), "fish")))).val() || {} };
}
export const flushScore = () => readP() ? submitScore(0).catch(() => null) : Promise.resolve(null);
export const takeGift = (day, gift, items) => decorTx(p => payGuest(p, day, gift, items));
