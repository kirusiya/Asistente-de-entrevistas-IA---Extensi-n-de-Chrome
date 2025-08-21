var globalWindow = self ?? window
var chrome = globalWindow.chrome

chrome.runtime.onInstalled.addListener(() => {
  console.log("Interview Assistant extension installed")
})

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log("[v0] Background received message:", request)

  if (request.action === "getTabInfo") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        sendResponse({ url: tabs[0].url, title: tabs[0].title })
      }
    })
    return true // Keep message channel open for async response
  }

  // Forward messages from content script to popup
  if (
    request.type &&
    ["recognition_started", "recognition_ended", "recognition_error", "transcript_received"].includes(request.type)
  ) {
    // Try to send to popup (if it's open)
    chrome.runtime.sendMessage(request).catch((error) => {
      console.log("[v0] Background: Could not forward message to popup:", error)
    })
  }

  return true
})
