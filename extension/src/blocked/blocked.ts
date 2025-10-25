// Blocked page logic
document.addEventListener('DOMContentLoaded', () => {
    // Try to get original domain from tab
    chrome.runtime.sendMessage({ type: 'GET_TAB_DOMAIN' }, (response) => {
      const domainEl = document.getElementById('domain');
      if (response?.domain) {
        domainEl!.textContent = response.domain;
      } else {
        domainEl!.textContent = 'Unknown site';
      }
    });
  
    // Unlock buttons
    document.querySelectorAll('button[data-minutes]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pattern = new URLSearchParams(window.location.search).get('pattern') || '*://*/*'; // Fallback
        const minutes = parseInt(btn.getAttribute('data-minutes')!);
        chrome.runtime.sendMessage({ type: 'PAID_UNLOCK', pattern, minutes });
      });
    });
  });
  
  // Listen for domain response (if sent from background)
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'SET_DOMAIN') {
      document.getElementById('domain')!.textContent = msg.domain;
    }
  });