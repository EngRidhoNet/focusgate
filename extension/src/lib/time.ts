// Time utilities
import { getStoredData } from '../lib/storage';  // Fix: Import getStoredData for isGlobalBlocked

export function generateUUID(): string {
    return crypto.randomUUID();
}

export const POMODORO_MODES = {
    focus: 25 * 60,
    short_break: 5 * 60,
    long_break: 15 * 60,
} as const;

export function getCurrentSlot(): { day: number; slot: number } {
    const now = new Date();
    const day = now.getDay(); // 0=Sun, 6=Sat
    const minutes = now.getHours() * 60 + now.getMinutes();
    const slot = Math.floor(minutes / 30); // 0-47
    return { day, slot };
}

export function isBlockedNow(pattern?: string): boolean {
    // TODO: Check per-site override if pattern provided
    // For now, placeholder: always false (extend to async/global in background)
    return false; // Placeholder; implement in applyRules
}

export async function isGlobalBlocked(): Promise<boolean> {
    const { day, slot } = getCurrentSlot();  // Fix: Destructuring used here
    const data = await getStoredData();
    const sched = data.globalSchedule || Array.from({ length: 7 }, () => Array.from({ length: 48 }, () => false));
    return sched[day][slot];
}