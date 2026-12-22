const HEADERS_TO_REMOVE = [
  "x-frame-options",
  "content-security-policy",
  "content-security-policy-report-only",
  "frame-options",
  "cross-origin-embedder-policy",
  "cross-origin-opener-policy",
  "cross-origin-resource-policy"
];

async function enableIframes() {
  const rule1 = Number(1);
  const rule2 = Number(2);

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [rule1, rule2],
    addRules: [
      {
        id: rule1,
        priority: 1,
        action: {
          type: "modifyHeaders",
          responseHeaders: HEADERS_TO_REMOVE.map((header) => ({
            header,
            operation: "remove"
          }))
        },
        condition: {
          urlFilter: "*",
          resourceTypes: ["sub_frame", "main_frame"]
        }
      },
      {
        id: rule2,
        priority: 1,
        action: {
          type: "modifyHeaders",
          requestHeaders: [
            { header: "Sec-Fetch-Dest", operation: "set", "value": "document" },
            { header: "Sec-Fetch-Site", operation: "set", "value": "none" }
          ]
        },
        condition: {
          urlFilter: "*",
          resourceTypes: ["sub_frame"]
        }
      }
    ]
  });

  await chrome.browsingData.remove(
    { origins: ["https://gemini.google.com", "https://google.com"] },
    { serviceWorkers: true }
  );
}

chrome.runtime.onInstalled.addListener(enableIframes);
chrome.runtime.onStartup.addListener(enableIframes);
enableIframes();
