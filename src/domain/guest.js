// 버전 13 오늘의 손님(순수 계산): 날짜로 정해지므로 서버 저장 없이 모든 폰이 같은 손님을 본다.
// 하루의 경계는 한국 시각 오전 5시(줍기 회차와 같음). 선물은 players 트랜잭션 한 번(가방 + done g_{일번호})으로만 지급.
import { addItems } from "./inventory.js";
import { rng } from "./fishrush.js";
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const fail = reason => ({ ok: false, reason });

export const guestDay = ms => Math.floor((ms + 14400000) / 86400000);   // +9시간 −5시간
export const guestKey = day => "g_" + day;
export const kstMonth = ms => new Date(ms + 14400000).getUTCMonth() + 1;   // 손님 날짜(오전 5시 경계)의 달
export const isWinter = (ms, months) => months.includes(kstMonth(ms));

// 버전 16: W.from 전날까지는 옛 손님 둘이 번갈아(지난 기록의 뜻이 바뀌지 않게), 그 뒤로는 7일 순서표 4벌을 돌린다
export function guestOf(day, W) {
  if (!Number.isSafeInteger(day) || day < 0 || !W || !Array.isArray(W.guests)) return null;
  const n = day - W.from, id = n < 0 ? W.old[day % W.old.length] : W.orders[Math.floor(n / 7) % W.orders.length][n % 7];
  return W.guests.find(g => g.id === id) || null;
}
// 사람마다 조금씩 다른 선물(같은 날 같은 사람은 언제나 같음)
export function giftOf(day, mid, guest, W) {
  const n = Number(String(mid).slice(1)) || 0, turn = day < W.from ? Math.floor(day / 2) : Math.floor((day - W.from) / 7);
  return guest.gifts[(turn + n) % guest.gifts.length];
}
export const gotGift = (player, day) => !!(record(player) && record(player.done) && player.done[guestKey(day)] === true);

export function payGuest(player, day, gift, items) {
  if (!record(player) || !Number.isSafeInteger(player.rev) || !record(player.inv) || !record(player.done) || !Number.isSafeInteger(day)) return fail("잘못된 요청");
  if (gotGift(player, day)) return { ok: true, player, changed: false };
  if (!record(gift) || !items || !items[gift.item] || !Number.isSafeInteger(gift.qty) || gift.qty < 1 || gift.qty > 5) return fail("잘못된 선물");
  const a = addItems(player.inv, { [gift.item]: gift.qty });
  if (!a.ok) return a;
  return { ok: true, changed: true, player: { ...player, inv: a.inv, done: { ...player.done, [guestKey(day)]: true }, rev: player.rev + 1 } };
}

// 폰에 적어 두는 부탁 진행(잃어버려도 다시 하면 됨). 날짜나 손님이 다르면 처음부터
export function progressOf(saved, day, guest) {
  if (!record(saved) || saved.day !== day || saved.id !== guest.id || !Array.isArray(saved.got)) return { day, id: guest.id, got: [] };
  return { day, id: guest.id, ...(saved.met === true ? { met: true } : {}), got: [...new Set(saved.got.filter(x => Number.isSafeInteger(x) && x >= 0 && x < 20))].slice(0, guest.need) };
}
// 눈더미: 번호는 내용표 순서로 고정(집을 옮겨 자리가 막혀도 다른 더미와 섞이지 않음). 막히지 않은 것 중 남은 개수만큼만 보여 준다
export const pilesLeft = (piles, got, need, free) => piles.map((p, i) => ({ ...p, i })).filter(p => !got.includes(p.i) && free(p.x, p.y)).slice(0, Math.max(0, need - got.length));
export const taskDone = (p, guest) => p.got.length >= guest.need;

// ---- 버전 16 ----
// 여우가 숨는 차례: 날짜로 섞은 줄(모든 폰이 같음). 앞에서부터 쓸 수 있는 첫 자리에 숨는다
export function hideOrder(day, n) { const r = rng(day * 7919 + 17), a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const hideNext = (day, spots, got, free) => { const i = hideOrder(day, spots.length).find(i => !got.includes(i) && free(spots[i].x, spots[i].y) && free(spots[i].x + 1, spots[i].y)); return i === undefined ? null : { ...spots[i], i }; };
// 편지를 넣을 집: 내 집을 뺀 다섯 집 중 날짜로 고른 세 집(집 번호 = 가족 번호)
export function mailTo(day, mid) { const o = ["m0", "m1", "m2", "m3", "m4", "m5"].filter(m => m !== mid); return [0, 2, 4].map(k => o[(day + k) % o.length]); }
// 종소리 순서: 판마다 3·4·5번, 같은 종이 세 번 이어지지 않음
export function bellSeq(day, round) { const r = rng(day * 131 + round * 7 + 3), a = []; while (a.length < 3 + round) { const k = Math.floor(r() * 4); if (a.length > 1 && a.at(-1) === k && a.at(-2) === k) continue; a.push(k); } return a; }
// 손님 수첩: 선물 받은 기록(done g_{일번호})에서 그날 손님을 다시 세므로 따로 저장하지 않는다
export function album(done, W, today) {
  const n = Object.fromEntries(W.guests.map(g => [g.id, 0])); if (!record(done)) return n;
  for (const [k, v] of Object.entries(done)) { if (v !== true || !/^g_[1-9]\d{0,5}$/.test(k)) continue; const d = Number(k.slice(2)), g = d <= today && guestOf(d, W); if (g) n[g.id]++; }
  return n;
}
export const BOOK = "gb_all", BOOK_GEMS = 3, BEST = 3;
export const fullBook = (done, W, today) => Object.values(album(done, W, today)).every(n => n > 0);
export function payBook(player, W, today, items) {
  if (!record(player) || !Number.isSafeInteger(player.rev) || !record(player.inv) || !record(player.done)) return fail("잘못된 요청");
  if (player.done[BOOK] === true) return { ok: true, player, changed: false };
  if (!fullBook(player.done, W, today) || !items || !items.gem) return fail("아직 다 못 만났어요");
  const a = addItems(player.inv, { gem: BOOK_GEMS }); if (!a.ok) return a;
  return { ok: true, changed: true, player: { ...player, inv: a.inv, done: { ...player.done, [BOOK]: true }, rev: player.rev + 1 } };
}
