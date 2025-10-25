// FocusPay — Background (MV3, TypeScript)
// Fitur:
// - Pomodoro engine (start/pause/reset/switch, notifikasi, broadcast ke popup)
// - Global & Per-site schedule (7×24, slot 30 menit) → time-aware blocking
// - Dynamic Rules (redirect ke /blocked) + rebuild saat slot berganti / state berubah
// - Capture origin via onRuleMatchedDebug (tabId → origin) untuk ditampilkan di Blocked page
// - Temporary Unlock (server via Stripe + optional local dev)
// - Entitlements sync polling dari backend (server unlocks & subscription)
//
// !!! SET URL BACKEND KAMU DI SINI !!!
const BACKEND_BASE = "http://localhost:8787"; // ganti ke URL deployment backend kamu
// --- Imports
import { emptyWeek } from "../lib/scheduler";
// --- Storage helpers
const storage = {
    async get(key, fallback) {
        const res = await chrome.storage.local.get(key);
        return (res?.[key] ?? fallback);
    },
    async set(key, value) {
        await chrome.storage.local.set({ [key]: value });
    },
    session: {
        async get(key, fallback) {
            const res = await chrome.storage.session.get(key);
            return (res?.[key] ?? fallback);
        },
        async set(key, value) {
            await chrome.storage.session.set({ [key]: value });
        }
    }
};
// --- Install ID (clientId) — persist per-install
async function getInstallId() {
    const id = await storage.get("installId", "");
    if (id)
        return id;
    const newId = crypto.randomUUID();
    await storage.set("installId", newId);
    return newId;
}
const DEFAULT_POMO = {
    mode: "idle",
    remainingMs: 25 * 60_000,
    config: { focusMin: 25, shortBreakMin: 5, longBreakMin: 15, longEvery: 4 },
    cycleCount: 0,
    running: false
};
// --- Alarm names
const ALARM_TICK = "FOCUSPAY_TICK"; // Pomodoro per 1s
const ALARM_SLOT = "FOCUSPAY_SLOT_CHECK"; // Cek pergantian slot 30 menit (tiap menit)
const ALARM_ENT = "FOCUSPAY_ENT_SYNC"; // Poll entitlements server (tiap 30s)
// --- Bootstrap initial state
async function ensureInitialState() {
    // Pomodoro
    const s = await storage.get("pomodoro", DEFAULT_POMO);
    await storage.set("pomodoro", s);
    // Schedules
    await storage.get("globalSchedule", emptyWeek()); // kalau tidak ada, get akan mengembalikan default
    const siteSchedules = await storage.get("siteSchedules", {});
    await storage.set("siteSchedules", siteSchedules);
    // Patterns seed
    const bp = await storage.get("blockedPatterns", []);
    if (!bp || bp.length === 0) {
        await storage.set("blockedPatterns", ["*://*.instagram.com/*", "*://*.tiktok.com/*"]);
    }
    // Temporary unlocks (local dev)
    await storage.get("temporaryUnlocks", []);
    // Server unlocks + subscription cache
    await storage.get("serverUnlocks", []);
    await storage.get("subscription", { clientId: "", status: "none" });
}
ensureInitialState().catch(console.error);
// --- Create alarms on install/update
chrome.runtime.onInstalled.addListener(async () => {
    await chrome.alarms.create(ALARM_TICK, { periodInMinutes: 1 / 60 }); // 1s
    await chrome.alarms.create(ALARM_SLOT, { periodInMinutes: 1 }); // 60s
    await chrome.alarms.create(ALARM_ENT, { periodInMinutes: 0.5 }); // 30s
});
// --- Helper: notification
function notify(title, message) {
    chrome.notifications.create({
        type: "basic",
        iconUrl: "icon/128.png",
        title,
        message: message ?? ""
    });
}
// --- Utils schedule
function isNowBlocked(grid, now = new Date()) {
    const wd = now.getDay(); // 0..6
    const h = now.getHours(); // 0..23
    const m = now.getMinutes(); // 0..59
    const idx = h * 2 + (m >= 30 ? 1 : 0); // 30-min slot
    return !!(grid?.[wd]?.[idx]);
}
async function syncEntitlements() {
    try {
        const clientId = await getInstallId();
        const resp = await fetch(`${BACKEND_BASE}/api/entitlements?clientId=${encodeURIComponent(clientId)}`);
        if (!resp.ok)
            throw new Error(`entitlements fetch failed: ${resp.status}`);
        const data = (await resp.json());
        await storage.set("serverUnlocks", data.unlocks);
        await storage.set("subscription", data.subscription);
        await recomputeRules();
    }
    catch (e) {
        // silent fail in background
    }
}
// --- Alarms handler (Pomodoro tick, Slot change, Entitlements poll)
chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === ALARM_TICK) {
        const s = await storage.get("pomodoro", DEFAULT_POMO);
        if (!s.running)
            return;
        const now = Date.now();
        const elapsed = s.startedAt ? now - s.startedAt : 0;
        const newRemaining = Math.max(0, s.remainingMs - elapsed);
        s.remainingMs = newRemaining;
        s.startedAt = now;
        if (newRemaining === 0) {
            if (s.mode === "focus") {
                s.cycleCount += 1;
                const isLong = s.cycleCount % s.config.longEvery === 0;
                s.mode = isLong ? "long_break" : "short_break";
                s.remainingMs = (isLong ? s.config.longBreakMin : s.config.shortBreakMin) * 60_000;
                s.running = false;
                notify("Focus selesai 🎉", isLong ? "Long break time!" : "Short break time!");
            }
            else {
                s.mode = "idle";
                s.remainingMs = s.config.focusMin * 60_000;
                s.running = false;
                notify("Break selesai", "Ayo mulai sesi fokus berikutnya!");
            }
            await storage.set("pomodoro", s);
            chrome.runtime.sendMessage({ type: "POMODORO_TICK", payload: s }).catch(() => { });
            await recomputeRules(); // status bisa mengubah override
            return;
        }
        await storage.set("pomodoro", s);
        chrome.runtime.sendMessage({ type: "POMODORO_TICK", payload: s }).catch(() => { });
        return;
    }
    if (alarm.name === ALARM_SLOT) {
        // cek pergantian slot — kita simpan idx terakhir agar minim rebuild
        const now = new Date();
        const idx = now.getHours() * 2 + (now.getMinutes() >= 30 ? 1 : 0);
        const last = await storage.session.get("lastSlotIndex", -1);
        if (idx !== last) {
            await storage.session.set("lastSlotIndex", idx);
            await recomputeRules();
        }
        return;
    }
    if (alarm.name === ALARM_ENT) {
        await syncEntitlements();
        return;
    }
});
// --- Messaging (Popup & Blocked)
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    (async () => {
        // Pomodoro controls
        if (msg.type === "POMODORO_GET") {
            const s = await storage.get("pomodoro", DEFAULT_POMO);
            sendResponse(s);
            return;
        }
        if (msg.type === "POMODORO_START") {
            const s = await storage.get("pomodoro", DEFAULT_POMO);
            if (!s.running) {
                s.running = true;
                s.startedAt = Date.now();
                await storage.set("pomodoro", s);
                await recomputeRules();
            }
            sendResponse({ ok: true });
            return;
        }
        if (msg.type === "POMODORO_PAUSE") {
            const s = await storage.get("pomodoro", DEFAULT_POMO);
            if (s.running && s.startedAt) {
                const now = Date.now();
                s.remainingMs = Math.max(0, s.remainingMs - (now - s.startedAt));
                s.running = false;
                s.startedAt = undefined;
                await storage.set("pomodoro", s);
                await recomputeRules();
            }
            sendResponse({ ok: true });
            return;
        }
        if (msg.type === "POMODORO_RESET") {
            const s = await storage.get("pomodoro", DEFAULT_POMO);
            s.mode = "idle";
            s.remainingMs = s.config.focusMin * 60_000;
            s.running = false;
            s.startedAt = undefined;
            await storage.set("pomodoro", s);
            await recomputeRules();
            sendResponse({ ok: true });
            return;
        }
        if (msg.type === "POMODORO_SWITCH_MODE") {
            const s = await storage.get("pomodoro", DEFAULT_POMO);
            s.mode = msg.payload; // "focus" | "short_break" | "long_break" | "idle"
            const m = s.mode;
            s.remainingMs =
                m === "focus"
                    ? s.config.focusMin * 60_000
                    : m === "short_break"
                        ? s.config.shortBreakMin * 60_000
                        : m === "long_break"
                            ? s.config.longBreakMin * 60_000
                            : s.config.focusMin * 60_000;
            s.running = false;
            s.startedAt = undefined;
            await storage.set("pomodoro", s);
            await recomputeRules();
            sendResponse({ ok: true });
            return;
        }
        // Blocked page asks: what's the origin for this tab?
        if (msg.type === "BLOCKED_GET_ORIGIN") {
            const tabId = sender.tab?.id;
            if (!tabId) {
                sendResponse({ origin: null });
                return;
            }
            const map = await storage.session.get("lastBlockedOrigin", {});
            sendResponse({ origin: map[String(tabId)] ?? null });
            return;
        }
        // Dev-only: local temporary unlock (optional)
        if (msg.type === "TEMP_UNLOCK") {
            const { pattern, minutes } = msg.payload;
            const tempUnlocks = await storage.get("temporaryUnlocks", []);
            const expiresAt = Date.now() + minutes * 60_000;
            const others = tempUnlocks.filter(u => u.pattern !== pattern);
            const next = [...others, { pattern, expiresAt }];
            await storage.set("temporaryUnlocks", next);
            await recomputeRules();
            sendResponse({ ok: true, expiresAt });
            return;
        }
        // Paid unlock via Stripe → create checkout & open tab
        if (msg.type === "PAID_UNLOCK") {
            const { pattern, minutes } = msg.payload;
            const clientId = await getInstallId();
            try {
                const resp = await fetch(`${BACKEND_BASE}/api/unlock/request`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ clientId, pattern, minutes })
                });
                const data = await resp.json();
                if (resp.ok && data.checkoutUrl) {
                    await chrome.tabs.create({ url: data.checkoutUrl });
                    sendResponse({ ok: true });
                }
                else {
                    sendResponse({ ok: false, error: data.error || "Failed to create checkout" });
                }
            }
            catch (e) {
                sendResponse({ ok: false, error: e.message });
            }
            return;
        }
    })();
    return true; // keep sendResponse async
});
// --- Dynamic rules compiler
async function recomputeRules() {
    const patterns = await storage.get("blockedPatterns", []);
    const globalSchedule = await storage.get("globalSchedule", emptyWeek());
    const siteSchedules = await storage.get("siteSchedules", {});
    const pomo = await storage.get("pomodoro", DEFAULT_POMO);
    // unlocks: server + local dev
    const serverUnlocks = await storage.get("serverUnlocks", []);
    const tempUnlocks = await storage.get("temporaryUnlocks", []);
    const nowMs = Date.now();
    const alive = (xs) => xs.filter(u => u.expiresAt > nowMs);
    const unlockAlive = [...alive(serverUnlocks), ...alive(tempUnlocks)];
    // bersihkan local dev unlock yang expired (rapi)
    if (alive(tempUnlocks).length !== tempUnlocks.length) {
        await storage.set("temporaryUnlocks", alive(tempUnlocks));
    }
    const now = new Date();
    const pomodoroActive = pomo.running && pomo.mode === "focus";
    // Hapus semua rules lama
    const old = await chrome.declarativeNetRequest.getDynamicRules();
    const oldIds = old.map(r => r.id);
    if (oldIds.length) {
        await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: oldIds });
    }
    if (patterns.length === 0)
        return;
    const rules = [];
    let nextId = 1000;
    for (const p of patterns) {
        // unlocked?
        const isUnlocked = unlockAlive.some(u => u.pattern === p);
        if (isUnlocked)
            continue;
        const siteGrid = siteSchedules[p];
        const blockedBySchedule = siteGrid ? isNowBlocked(siteGrid, now) : isNowBlocked(globalSchedule, now);
        const shouldBlock = pomodoroActive || blockedBySchedule;
        if (!shouldBlock)
            continue;
        rules.push({
            id: nextId++,
            priority: 1,
            action: {
                type: chrome.declarativeNetRequest.RuleActionType.REDIRECT,
                redirect: { extensionPath: "/blocked/index.html" }
            },
            condition: {
                urlFilter: p,
                resourceTypes: [chrome.declarativeNetRequest.ResourceType.MAIN_FRAME]
            }
        });
    }
    if (rules.length) {
        await chrome.declarativeNetRequest.updateDynamicRules({ addRules: rules });
    }
}
// --- Capture origin robust (different @types/chrome variants)
chrome.declarativeNetRequest.onRuleMatchedDebug?.addListener(async (info) => {
    try {
        const anyInfo = info;
        const tabId = anyInfo.tabId ?? anyInfo.request?.tabId;
        const url = anyInfo.request?.url ?? anyInfo.request?.documentUrl ?? anyInfo.request?.initiator;
        if (!tabId || !url)
            return;
        const map = await storage.session.get("lastBlockedOrigin", {});
        map[String(tabId)] = url;
        await storage.session.set("lastBlockedOrigin", map);
    }
    catch (e) {
        console.warn("onRuleMatchedDebug error", e);
    }
});
// --- Initial compute & first entitlements sync
recomputeRules().catch(console.error);
syncEntitlements().catch(() => { });
