import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState, useCallback } from "react";
function msToMMSS(ms) {
    const s = Math.floor(ms / 1000);
    const mm = Math.floor(s / 60)
        .toString()
        .padStart(2, "0");
    const ss = (s % 60).toString().padStart(2, "0");
    return `${mm}:${ss}`;
}
export function App() {
    const [s, setS] = useState(null);
    const pull = useCallback(() => {
        chrome.runtime.sendMessage({ type: "POMODORO_GET" }, (resp) => setS(resp));
    }, []);
    useEffect(() => {
        pull();
        const handler = (msg) => {
            if (msg?.type === "POMODORO_TICK")
                setS(msg.payload);
        };
        chrome.runtime.onMessage.addListener(handler);
        return () => chrome.runtime.onMessage.removeListener(handler);
    }, [pull]);
    const start = () => chrome.runtime.sendMessage({ type: "POMODORO_START" }, pull);
    const pause = () => chrome.runtime.sendMessage({ type: "POMODORO_PAUSE" }, pull);
    const reset = () => chrome.runtime.sendMessage({ type: "POMODORO_RESET" }, pull);
    const switchMode = (m) => chrome.runtime.sendMessage({ type: "POMODORO_SWITCH_MODE", payload: m }, pull);
    if (!s)
        return _jsx("div", { className: "text-sm", children: "Loading\u2026" });
    return (_jsxs("div", { className: "flex flex-col gap-3", children: [_jsx("h1", { className: "text-lg font-semibold", children: "FocusPay" }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { className: `px-2 py-1 rounded ${s.mode === "focus" ? "bg-black text-white" : "bg-gray-200"}`, onClick: () => switchMode("focus"), children: "Focus" }), _jsx("button", { className: `px-2 py-1 rounded ${s.mode === "short_break" ? "bg-black text-white" : "bg-gray-200"}`, onClick: () => switchMode("short_break"), children: "Short" }), _jsx("button", { className: `px-2 py-1 rounded ${s.mode === "long_break" ? "bg-black text-white" : "bg-gray-200"}`, onClick: () => switchMode("long_break"), children: "Long" })] }), _jsx("div", { className: "text-4xl font-mono text-center", children: msToMMSS(s.remainingMs) }), _jsxs("div", { className: "text-xs text-center", children: ["Mode: ", _jsx("span", { className: "font-semibold", children: s.mode }), " \u00B7 Cycles: ", s.cycleCount] }), _jsxs("div", { className: "flex gap-2", children: [!s.running ? (_jsx("button", { className: "flex-1 bg-green-600 text-white py-2 rounded", onClick: start, children: "Start" })) : (_jsx("button", { className: "flex-1 bg-yellow-500 text-white py-2 rounded", onClick: pause, children: "Pause" })), _jsx("button", { className: "flex-1 bg-gray-300 py-2 rounded", onClick: reset, children: "Reset" })] }), _jsx("a", { href: "../options/index.html", target: "_blank", className: "text-xs underline text-blue-600", children: "Open Options" }), _jsx("div", { className: "text-[10px] text-gray-500", children: "Step 1: Dynamic rules memblokir sample domain (Instagram/TikTok). Step 2 nanti: CRUD rules & Scheduler." })] }));
}
