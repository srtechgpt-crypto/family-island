// 버전 14 섬 별(순수 계산): 한 사람이 하루에 일마다 한 개씩(다섯 가지). 숫자를 더하지 않고 칸을 만들기만 하므로 겹치거나 빠지지 않는다.
// stars/d{일번호}/{mid}/{일} = 서버 시각. 일번호는 손님과 같은 한국 시각 오전 5시 경계(guestDay)
import { addItems } from "./inventory.js";
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const fail = reason => ({ ok: false, reason });
export const ACTS = ["guest", "rush", "pick", "fish", "farm"];
export const NEED = { guest: 1, rush: 1, pick: 20, fish: 2, farm: 1 };
export const dayKey = day => "d" + day;
const utcDay = (y, m) => Date.UTC(y, m, 1) / 86400000;

// 겨울 = 12월 1일 ~ 2월 말일의 일번호. 겨울이 아니면 null
export function seasonOf(day) {
  if (!Number.isSafeInteger(day) || day < 0) return null;
  const d = new Date(day * 86400000), m = d.getUTCMonth(), y = d.getUTCFullYear() - (m < 6 ? 1 : 0);
  const s = { id: "w" + y, from: utcDay(y, 11), to: utcDay(y + 1, 2) - 1 };
  return day >= s.from && day <= s.to ? s : null;
}
// 겨울이 끝난 뒤 14일까지는 못 받은 단계 보석을 받을 수 있다
export const paySeason = day => seasonOf(day) || (Number.isSafeInteger(day) && day >= 14 ? [14, 1].map(n => seasonOf(day - n)).find(Boolean) || null : null);

export function totalStars(days, season) {
  if (!record(days) || !season) return 0;
  let n = 0;
  for (const [k, people] of Object.entries(days)) {
    const day = /^d\d{5}$/.test(k) ? Number(k.slice(1)) : NaN;
    if (!(day >= season.from && day <= season.to) || !record(people)) continue;
    for (const [mid, acts] of Object.entries(people)) if (/^m[0-5]$/.test(mid) && record(acts)) for (const a of ACTS) if (acts[a]) n++;
  }
  return n;
}
export const mine = (days, day, mid) => { const v = record(days) && record(days[dayKey(day)]) ? days[dayKey(day)][mid] : null; return ACTS.filter(a => record(v) && v[a]); };
export const levelOf = (total, steps) => steps.filter(s => total >= s.need).length;
export const nextStep = (total, steps) => steps.find(s => total < s.need) || null;

// 단계 보석: 열린 단계 중 아직 안 받은 것을 한 번에(가방 + done 한 트랜잭션)
export const stepKey = (season, i) => `st_${season.id}_${i + 1}`;
export function payStars(player, season, level, items) {
  if (!record(player) || !Number.isSafeInteger(player.rev) || !record(player.inv) || !record(player.done) || !season || !Number.isSafeInteger(level) || level < 0 || level > 9 || !items || !items.gem) return fail("잘못된 요청");
  const due = Array.from({ length: level }, (_, i) => stepKey(season, i)).filter(k => player.done[k] !== true);
  if (!due.length) return { ok: true, player, changed: false, n: 0 };
  const a = addItems(player.inv, { gem: due.length }); if (!a.ok) return a;
  return { ok: true, changed: true, n: due.length, player: { ...player, inv: a.inv, done: { ...player.done, ...Object.fromEntries(due.map(k => [k, true])) }, rev: player.rev + 1 } };
}

// 폰에 적어 두는 것: 보낼 별 목록 q = [[일번호, 일]…], 오늘 진행 수 n. 잘못된 값은 버린다
export function readNote(raw, day) {
  const q = record(raw) && Array.isArray(raw.q) ? raw.q.filter(e => Array.isArray(e) && Number.isSafeInteger(e[0]) && e[0] >= day - 1 && e[0] <= day && ACTS.includes(e[1])) : [];
  const ok = record(raw) && raw.day === day, cnt = k => { const v = ok ? raw[k] : 0; return Number.isSafeInteger(v) && v > 0 ? Math.min(v, NEED[k]) : 0; };
  return { day, pick: cnt("pick"), fish: cnt("fish"), q: q.filter((e, i) => q.findIndex(f => f[0] === e[0] && f[1] === e[1]) === i) };
}
export const queued = (note, day, act) => note.q.some(e => e[0] === day && e[1] === act);
export const enqueue = (note, day, act) => ACTS.includes(act) && !queued(note, day, act) ? { ...note, q: [...note.q, [day, act]] } : note;
export const dequeue = (note, day, act) => ({ ...note, q: note.q.filter(e => !(e[0] === day && e[1] === act)) });
