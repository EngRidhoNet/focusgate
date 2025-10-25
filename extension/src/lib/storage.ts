// Wrapper for chrome.storage
export interface StoredData {
    blockedPatterns: string[];
    globalSchedule: boolean[][]; // [7 days][48 slots]
    siteOverrides?: Record<string, boolean[][]>;
    tempUnlocks?: Record<string, number>; // pattern -> expiresAt
    clientId?: string;
}

export interface PomodoroState {
    mode: 'focus' | 'short_break' | 'long_break';
    endsAt: number | null;
    running: boolean;
    cycleCount: number;
}

export async function getStoredData(): Promise<StoredData> {
    return new Promise((resolve) => {
        chrome.storage.sync.get(null, (result) => resolve(result as StoredData));
    });
}

export async function setStoredData(data: Partial<StoredData>): Promise<void> {
    return new Promise((resolve) => {
        chrome.storage.sync.set(data, resolve);
    });
}

const DEFAULT_POMODORO_STATE: PomodoroState = {
    mode: 'focus',
    endsAt: null,
    running: false,
    cycleCount: 0,
};

export async function getPomodoroState(): Promise<PomodoroState> {
    return new Promise((resolve) => {
        chrome.storage.local.get('pomodoro', (result: { pomodoro?: PomodoroState }) => {  // Fix: Type result
            resolve({
                ...DEFAULT_POMODORO_STATE,
                ...(result.pomodoro || {})  // Fix: Safe spread optional pomodoro
            });
        });
    });
}

export async function setPomodoroState(state: PomodoroState): Promise<void> {
    return new Promise((resolve) => {
        chrome.storage.local.set({ pomodoro: state }, resolve);
    });
}