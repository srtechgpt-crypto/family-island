// 버전 13 오늘의 손님(순수 계산): 날짜로 정해지므로 서버 저장 없이 모든 폰이 같은 손님을 본다.
// 하루의 경계는 한국 시각 오전 5시(줍기 회차와 같음). 선물은 players 트랜잭션 한 번(가방 + done g_{일번호})으로만 지급.
import { addItems } from "./inventory.js";
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const fail = reason => ({ ok: false, reason });

export const guestDay = ms => Math.floor((ms + 14400000) / 86400000);   // +9시간 −5시간
export const guestKey = day => "g_" + day;
export const kstMonth = ms => new Date(ms + 32400000).getUTCMonth() + 1;
export const isWinter = (ms, months) => months.includes(kstMonth(ms));

export function guestOf(day, guests) {
  if (!Number.isSafeInteger(day) || day < 0 || !Array.isArray(guests) || !guests.length) return null;
  return guests[day % guests.length];
}
// 사람마다 조금씩 다른 선물(같은 날 같은 사람은 언제나 같음)
export function giftOf(day, mid, guest) {
  const n = Number(String(mid).slice(1)) || 0;
  return guest.gifts[(Math.floor(day / 2) + n) % guest.gifts.length];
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
  return { day, id: guest.id, got: [...new Set(saved.got.filter(x => Number.isSafeInteger(x) && x >= 0 && x < 20))].slice(0, guest.need) };
}
// 눈더미: 번호는 내용표 순서로 고정(집을 옮겨 자리가 막혀도 다른 더미와 섞이지 않음). 막히지 않은 것 중 남은 개수만큼만 보여 준다
export const pilesLeft = (piles, got, need, free) => piles.map((p, i) => ({ ...p, i })).filter(p => !got.includes(p.i) && free(p.x, p.y)).slice(0, Math.max(0, need - got.length));
export const taskDone = (p, guest) => p.got.length >= guest.need;
