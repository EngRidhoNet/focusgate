export function emptyDay() {
    return Array(48).fill(false);
}
export function emptyWeek() {
    return { 0: emptyDay(), 1: emptyDay(), 2: emptyDay(), 3: emptyDay(), 4: emptyDay(), 5: emptyDay(), 6: emptyDay() };
}
// Convert jam:menit ke index slot (30 menit per slot)
export function timeToSlotIndex(hours, minutes) {
    const h = Math.min(Math.max(hours, 0), 23);
    const m = Math.min(Math.max(minutes, 0), 59);
    return h * 2 + (m >= 30 ? 1 : 0);
}
export function isBlockedNow(grid, now) {
    const weekday = now.getDay();
    const slot = timeToSlotIndex(now.getHours(), now.getMinutes());
    const row = grid[weekday] ?? [];
    return !!row[slot];
}
export function currentSlotIndex(date = new Date()) {
    return timeToSlotIndex(date.getHours(), date.getMinutes());
}
// Hitung ms ke pergantian slot 30 menit berikutnya
export function msUntilNextSlot(date = new Date()) {
    const minutes = date.getMinutes();
    const seconds = date.getSeconds();
    const ms = date.getMilliseconds();
    const nextHalf = minutes < 30 ? 30 : 60;
    const remainMin = nextHalf - minutes - 1;
    const remainSec = 59 - seconds;
    const remainMs = 1000 - ms;
    return (remainMin * 60 + remainSec) * 1000 + remainMs;
}
