// Background service worker (MV3)
import { updateRules } from '../lib/dnr';
import { getStoredData, setStoredData, getPomodoroState, setPomodoroState } from '../lib/storage';
import { generateUUID, isGlobalBlocked, POMODORO_MODES } from '../lib/time';
import { BACKEND_BASE } from '../lib/api';

// Listen for messages from content/popup/options/blocked
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg.type) {
      case 'APPLY_RULES':
        await applyRules();
        break;
      case 'PAID_UNLOCK':
        await handlePaidUnlock(msg.pattern, msg.minutes);
        break;
      case 'POMODORO_START':
        await startPomodoro(msg.mode);
        break;
      case 'POMODORO_PAUSE':
        await pausePomodoro();
        break;
      case 'POMODORO_RESET':
        await resetPomodoro();
        break;
      case 'GET_TAB_DOMAIN':
        if (sender.tab?.id) {
          const tab = await new Promise<chrome.tabs.Tab | undefined>((resolve) => {
            chrome.tabs.get(sender.tab!.id!, resolve);
          });
          sendResponse({ domain: tab ? new URL(tab.url || '').hostname : 'Unknown' });
        }
        break;
      default:
        break;
    }
  })().then(() => sendResponse({ success: true })).catch(console.error);
  return true;
});

// Capture original URL via DNR feedback (Fix: Correct type MatchedRuleInfoDebug)
chrome.declarativeNetRequest.onRuleMatchedDebug.addListener((info: chrome.declarativeNetRequest.MatchedRuleInfoDebug) => {
  // Akses URL dari request (valid di tipe ini)
  const url = info.request.url || '';
  chrome.storage.local.set({ lastBlockedUrl: url });
});

// On install/startup: Init clientId, apply rules
chrome.runtime.onInstalled.addListener(async () => {
  let data = await getStoredData();
  if (!data.clientId) {
    data.clientId = generateUUID();
    await setStoredData(data);
  }
  if (!data.globalSchedule) {
    data.globalSchedule = Array.from({ length: 7 }, () => Array.from({ length: 48 }, () => false));
    await setStoredData(data);
  }
  await applyRules();
  chrome.alarms.create('checkRules', { periodInMinutes: 1 });
});

chrome.runtime.onStartup.addListener(applyRules);

// Alarm listener
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'checkRules') {
    await applyRules();
  } else if (alarm.name.startsWith('unlockExpiry_')) {
    const pattern = alarm.name.split('_')[1];
    await expireUnlock(pattern);
  } else if (alarm.name === 'pomodoroTick') {
    await tickPomodoro();
  }
});

// Apply DNR rules
async function applyRules() {
  const data = await getStoredData();
  const patterns = data.blockedPatterns || [];
  const tempUnlocks = data.tempUnlocks || {};

  const pomodoro = await getPomodoroState();
  const isFocusActive = pomodoro.running && pomodoro.mode === 'focus' && Date.now() < (pomodoro.endsAt || 0);

  const isScheduleBlocked = await isGlobalBlocked();

  const nowBlocked = isFocusActive || isScheduleBlocked;

  const activeRules: chrome.declarativeNetRequest.Rule[] = [];
  let ruleId = 1;

  for (const pattern of patterns) {
    const expiresAt = tempUnlocks[pattern];
    const isUnlocked = expiresAt && Date.now() < expiresAt;

    if (nowBlocked && !isUnlocked) {
      activeRules.push({
        id: ruleId++,
        priority: 1,
        action: { 
          type: 'redirect' as chrome.declarativeNetRequest.RuleActionType,
          redirect: { extensionPath: '/blocked/index.html' } 
        },
        condition: {
          urlFilter: pattern,
          resourceTypes: ['main_frame' as chrome.declarativeNetRequest.ResourceType],
        },
      });
    }
  }

  await updateRules(activeRules);
}

// Handle paid unlock
async function handlePaidUnlock(pattern: string, minutes: number) {
  const data = await getStoredData();
  const clientId = data.clientId!;

  try {
    const res = await fetch(`${BACKEND_BASE}/api/unlock/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, pattern, minutes }),
    });
    const { checkoutUrl } = await res.json();

    chrome.tabs.create({ url: checkoutUrl });

    const pollInterval = setInterval(async () => {
      const entRes = await fetch(`${BACKEND_BASE}/api/entitlements?clientId=${clientId}`);
      if (!entRes.ok) return;
      const { unlocks } = await entRes.json();
      const unlock = unlocks.find((u: any) => u.pattern === pattern && Date.now() < u.expiresAt);
      if (unlock) {
        data.tempUnlocks = { ...data.tempUnlocks, [pattern]: unlock.expiresAt };
        await setStoredData(data);
        chrome.alarms.create(`unlockExpiry_${pattern}`, { when: unlock.expiresAt });
        clearInterval(pollInterval);
        await applyRules();
        chrome.notifications.create({
          type: 'basic',
          iconUrl: '/icon/48.png',
          title: 'Unlock Successful!',
          message: `${pattern} unlocked for ${minutes} min.`,
        });
      }
    }, 15000);

    setTimeout(() => clearInterval(pollInterval), 5 * 60 * 1000);
  } catch (err) {
    console.error('Unlock error:', err);
  }
}

async function expireUnlock(pattern: string) {
  const data = await getStoredData();
  if (data.tempUnlocks?.[pattern]) {
    delete data.tempUnlocks[pattern];
    await setStoredData(data);
    await applyRules();
  }
}

// Pomodoro handlers
async function startPomodoro(mode: keyof typeof POMODORO_MODES) {
  let state = await getPomodoroState();
  const durations = POMODORO_MODES;
  state.mode = mode;
  state.endsAt = Date.now() + (durations[mode] * 1000 * 60);
  state.running = true;
  if (!state.cycleCount) state.cycleCount = 0;
  await setPomodoroState(state);
  chrome.alarms.create('pomodoroTick', { periodInMinutes: 0.1 });
  await applyRules();
}

async function pausePomodoro() {
  let state = await getPomodoroState();
  state.running = false;
  await setPomodoroState(state);
}

async function resetPomodoro() {
  const state = { mode: 'focus' as const, endsAt: null, running: false, cycleCount: 0 };
  await setPomodoroState(state);
  chrome.alarms.clear('pomodoroTick');
  await applyRules();
}

async function tickPomodoro() {
  let state = await getPomodoroState();
  if (!state.running || !state.endsAt || Date.now() < state.endsAt) return;

  const durations = POMODORO_MODES;
  if (state.mode === 'focus') {
    state.cycleCount++;
    state.mode = state.cycleCount % 4 === 0 ? 'long_break' : 'short_break';
  } else {
    state.mode = 'focus';
    state.cycleCount = 0;
  }
  state.endsAt = Date.now() + (durations[state.mode] * 1000 * 60);
  await setPomodoroState(state);
  chrome.notifications.create({
    type: 'basic',
    iconUrl: '/icon/48.png',
    title: `${state.mode.toUpperCase()} Time!`,
    message: `Next: ${state.mode === 'focus' ? 'Work' : 'Break'} for ${durations[state.mode]} min.`,
  });
  await applyRules();
}