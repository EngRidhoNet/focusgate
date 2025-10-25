import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { isValidPattern, normalizePattern } from "../lib/patterns";
import { emptyWeek } from "../lib/scheduler";
async function getPatterns() {
    const res = await chrome.storage.local.get("blockedPatterns");
    return (res.blockedPatterns ?? []);
}
async function setPatterns(arr) {
    await chrome.storage.local.set({ blockedPatterns: arr });
}
async function getGlobalSchedule() {
    const res = await chrome.storage.local.get("globalSchedule");
    return (res.globalSchedule ?? emptyWeek());
}
async function setGlobalSchedule(grid) {
    await chrome.storage.local.set({ globalSchedule: grid });
}
async function getSiteSchedules() {
    const res = await chrome.storage.local.get("siteSchedules");
    return (res.siteSchedules ?? {});
}
async function setSiteSchedules(obj) {
    await chrome.storage.local.set({ siteSchedules: obj });
}
function uuid() {
    return crypto.getRandomValues(new Uint32Array(4)).join("-");
}
function usePatterns() {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const reload = async () => {
        setLoading(true);
        const p = await getPatterns();
        setItems(p);
        setLoading(false);
    };
    useEffect(() => { reload(); }, []);
    return { items, setItems, reload, loading };
}
function useGlobalSchedule() {
    const [grid, setGrid] = useState(emptyWeek());
    const [loading, setLoading] = useState(true);
    const reload = async () => {
        setLoading(true);
        const g = await getGlobalSchedule();
        setGrid(structuredClone(g));
        setLoading(false);
    };
    useEffect(() => { reload(); }, []);
    const persist = async (g) => {
        setGrid(structuredClone(g));
        await setGlobalSchedule(g);
    };
    return { grid, persist, loading, reload };
}
function useSiteSchedules() {
    const [map, setMap] = useState({});
    const [loading, setLoading] = useState(true);
    const reload = async () => {
        setLoading(true);
        const s = await getSiteSchedules();
        setMap(structuredClone(s));
        setLoading(false);
    };
    useEffect(() => { reload(); }, []);
    const persist = async (key, grid) => {
        const next = structuredClone(map);
        next[key] = grid;
        setMap(next);
        await setSiteSchedules(next);
    };
    const remove = async (key) => {
        const next = structuredClone(map);
        delete next[key];
        setMap(next);
        await setSiteSchedules(next);
    };
    return { map, loading, reload, persist, remove };
}
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function ScheduleGridEditor({ grid, onChange }) {
    const [dragging, setDragging] = useState(null);
    const refMouseDownValue = useRef(false);
    const handleMouseDown = (d, s) => (e) => {
        e.preventDefault();
        const targetValue = !(grid[d]?.[s]);
        refMouseDownValue.current = targetValue;
        const next = structuredClone(grid);
        (next[d] ??= Array(48).fill(false))[s] = targetValue;
        onChange(next);
        setDragging(targetValue);
    };
    const handleMouseEnter = (d, s) => (e) => {
        if (dragging === null)
            return;
        const next = structuredClone(grid);
        (next[d] ??= Array(48).fill(false))[s] = refMouseDownValue.current;
        onChange(next);
    };
    const handleMouseUp = () => setDragging(null);
    useEffect(() => {
        window.addEventListener("mouseup", handleMouseUp);
        return () => window.removeEventListener("mouseup", handleMouseUp);
    }, []);
    return (_jsxs("div", { className: "border rounded", children: [_jsxs("div", { className: "grid grid-cols-[80px_repeat(24,1fr)] text-xs", children: [_jsx("div", { className: "bg-gray-100 p-2 sticky left-0 z-10", children: "Day/Time" }), Array.from({ length: 24 }).map((_, h) => (_jsxs("div", { className: "bg-gray-100 p-1 text-center", children: [h, ":00"] }, h))), days.map((label, d) => (_jsxs(React.Fragment, { children: [_jsx("div", { className: "p-2 font-medium bg-gray-50 sticky left-0 z-10", children: label }), Array.from({ length: 24 }).map((_, h) => {
                                const s1 = h * 2, s2 = h * 2 + 1;
                                const v1 = grid[d]?.[s1] ?? false;
                                const v2 = grid[d]?.[s2] ?? false;
                                return (_jsxs("div", { className: "flex h-6", children: [_jsx("div", { className: `flex-1 border ${v1 ? "bg-rose-500/60" : "bg-white"}`, onMouseDown: handleMouseDown(d, s1), onMouseEnter: handleMouseEnter(d, s1), title: `${label} ${h}:00 - ${h}:30` }), _jsx("div", { className: `flex-1 border ${v2 ? "bg-rose-500/60" : "bg-white"}`, onMouseDown: handleMouseDown(d, s2), onMouseEnter: handleMouseEnter(d, s2), title: `${label} ${h}:30 - ${h + 1}:00` })] }, `${d}-${h}`));
                            })] }, label)))] }), _jsxs("div", { className: "p-2 text-[11px] text-gray-500", children: ["Klik/drag untuk menandai slot ", _jsx("span", { className: "text-rose-600 font-medium", children: "terblokir" }), "."] })] }));
}
function OptionsApp() {
    // PATTERNS
    const { items, setItems, loading: loadingPatterns } = usePatterns();
    const [input, setInput] = useState("");
    const [err, setErr] = useState(null);
    const rows = useMemo(() => items.map((p) => ({ id: uuid(), pattern: p })), [items]);
    const onAdd = async () => {
        setErr(null);
        const raw = input.trim();
        if (!raw)
            return;
        const candidate = normalizePattern(raw);
        if (!isValidPattern(candidate)) {
            setErr("Format tidak valid. Contoh: *://*.instagram.com/*");
            return;
        }
        if (items.includes(candidate)) {
            setErr("Pattern sudah ada.");
            return;
        }
        const next = [...items, candidate];
        await setPatterns(next);
        setItems(next);
        setInput("");
    };
    const onRemove = async (pattern) => {
        const next = items.filter((p) => p !== pattern);
        await setPatterns(next);
        setItems(next);
    };
    const onReset = async () => {
        const def = ["*://*.instagram.com/*", "*://*.tiktok.com/*"];
        await setPatterns(def);
        setItems(def);
    };
    const onInputChange = (e) => setInput(e.target.value);
    // SCHEDULES
    const { grid: globalGrid, persist: persistGlobal, loading: loadingGlobal } = useGlobalSchedule();
    const { map: siteMap, persist: persistSite, remove: removeSiteSchedule, loading: loadingSite } = useSiteSchedules();
    const [activeTab, setActiveTab] = useState("global");
    const [selectedPattern, setSelectedPattern] = useState(null);
    const siteGrid = useMemo(() => {
        if (!selectedPattern)
            return emptyWeek();
        return siteMap[selectedPattern] ?? emptyWeek();
    }, [selectedPattern, siteMap]);
    const onSiteGridChange = (g) => {
        if (!selectedPattern)
            return;
        void persistSite(selectedPattern, g);
    };
    const onClearSiteSchedule = () => {
        if (!selectedPattern)
            return;
        void removeSiteSchedule(selectedPattern);
    };
    return (_jsxs("div", { className: "max-w-5xl mx-auto p-6 space-y-8", children: [_jsxs("header", { children: [_jsx("h1", { className: "text-2xl font-semibold", children: "FocusPay \u2014 Options" }), _jsx("p", { className: "text-sm text-gray-600", children: "Step 4: Per-site schedule override + Temporary unlock (dev)." })] }), _jsxs("section", { className: "space-y-2", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Blocked Patterns" }), _jsxs("div", { className: "flex gap-2", children: [_jsx("input", { className: "flex-1 border rounded px-3 py-2 text-sm", placeholder: "*://*.instagram.com/*", value: input, onChange: onInputChange }), _jsx("button", { className: "px-3 py-2 rounded bg-black text-white text-sm", onClick: onAdd, children: "Add" }), _jsx("button", { className: "px-3 py-2 rounded bg-gray-200 text-sm", onClick: onReset, children: "Reset sample" })] }), err && _jsx("div", { className: "text-xs text-red-600", children: err }), loadingPatterns ? _jsx("div", { className: "text-sm", children: "Loading\u2026" }) : (items.length === 0 ? _jsx("div", { className: "text-sm text-gray-600", children: "Belum ada pattern." }) : (_jsx("ul", { className: "divide-y border rounded", children: rows.map((r) => (_jsxs("li", { className: "flex items-center justify-between px-3 py-2", children: [_jsx("span", { className: "font-mono text-sm", children: r.pattern }), _jsx("button", { className: "text-xs px-2 py-1 rounded bg-rose-600 text-white", onClick: () => onRemove(r.pattern), children: "Remove" })] }, r.id))) })))] }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => setActiveTab("global"), className: `px-3 py-2 rounded ${activeTab === "global" ? "bg-black text-white" : "bg-gray-200"}`, children: "Global Schedule" }), _jsx("button", { onClick: () => setActiveTab("site"), className: `px-3 py-2 rounded ${activeTab === "site" ? "bg-black text-white" : "bg-gray-200"}`, children: "Per-Site Schedule" })] }), activeTab === "global" && (_jsxs("section", { className: "space-y-2", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Global Schedule (7\u00D724, 30-minute slots)" }), loadingGlobal ? _jsx("div", { className: "text-sm", children: "Loading\u2026" }) :
                        _jsx(ScheduleGridEditor, { grid: globalGrid, onChange: (g) => void persistGlobal(g) }), _jsx("div", { className: "text-[11px] text-gray-500", children: "Global dipakai jika pattern tidak punya override." })] })), activeTab === "site" && (_jsxs("section", { className: "space-y-3", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Per-Site Schedule" }), _jsxs("div", { className: "flex gap-2 items-center", children: [_jsxs("select", { className: "border rounded px-3 py-2 text-sm", value: selectedPattern ?? "", onChange: (e) => setSelectedPattern(e.target.value || null), children: [_jsx("option", { value: "", children: "\u2014 pilih pattern \u2014" }), items.map((p) => _jsx("option", { value: p, children: p }, p))] }), selectedPattern && siteMap[selectedPattern] && (_jsx("button", { className: "px-3 py-2 rounded bg-gray-200 text-sm", onClick: onClearSiteSchedule, children: "Hapus override" }))] }), !selectedPattern ? (_jsx("div", { className: "text-sm text-gray-600", children: "Pilih pattern untuk mengedit override." })) : loadingSite ? (_jsx("div", { className: "text-sm", children: "Loading\u2026" })) : (_jsx(ScheduleGridEditor, { grid: siteGrid, onChange: onSiteGridChange })), _jsxs("div", { className: "text-[11px] text-gray-500", children: ["Override ini ", _jsx("b", { children: "menggantikan" }), " global untuk pattern terpilih."] })] })), _jsxs("section", { children: [_jsx("h2", { className: "text-lg font-semibold mb-2", children: "Next (Step 5)" }), _jsxs("ul", { className: "list-disc pl-6 text-sm space-y-1", children: [_jsx("li", { children: "Stripe Checkout + Webhook \u2192 entitlements & unlock berbayar" }), _jsx("li", { children: "Stats & Badge timer" })] })] })] }));
}
createRoot(document.getElementById("root")).render(_jsx(OptionsApp, {}));
