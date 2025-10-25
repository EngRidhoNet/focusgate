// DNR helpers for dynamic rules
let nextRuleId = 1000; // Start high to avoid conflicts

export async function updateRules(newRules: chrome.declarativeNetRequest.Rule[]) {
    // Get current rules (Fix: undefined instead of null for filter)
    const currentRules = await new Promise<chrome.declarativeNetRequest.Rule[]>((resolve) => {
        chrome.declarativeNetRequest.getDynamicRules(undefined, (rules) => resolve(rules));
    });

    // Rules to remove (all current, since dynamic)
    const removeRuleIds = currentRules.map((r) => r.id);

    // Add new rules with unique IDs
    const addRules = newRules.map((rule) => ({ ...rule, id: nextRuleId++ }));

    await new Promise<void>((resolve) => {
        chrome.declarativeNetRequest.updateDynamicRules(
            { removeRuleIds, addRules },
            resolve
        );
    });
}