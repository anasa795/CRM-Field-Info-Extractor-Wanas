// Inject script into CRM page
const script = document.createElement('script');
script.src = chrome.runtime.getURL('injected.js');
(document.head || document.documentElement).appendChild(script);

// Listen for messages from the page
window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  if (event.data.type && event.data.type === "FROM_PAGE") {
    chrome.runtime.sendMessage(event.data.payload);
  }
});
