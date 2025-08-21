// Content script for Interview Assistant
// This script runs on all web pages and can interact with the page content

var globalWindow = window ?? self
var chrome = globalWindow.chrome

console.log("Interview Assistant content script loaded")

class ContentSpeechRecognition {
  constructor() {
    this.recognition = null
    this.isListening = false
    this.manualStop = false
    this.accumulatedTranscript = ""
    this.initializeSpeechRecognition()
  }

  initializeSpeechRecognition() {
    if ("webkitSpeechRecognition" in globalWindow || "SpeechRecognition" in globalWindow) {
      const SpeechRecognition = globalWindow.SpeechRecognition || globalWindow.webkitSpeechRecognition
      this.recognition = new SpeechRecognition()

      this.recognition.continuous = true
      this.recognition.interimResults = true
      this.recognition.lang = "en-US"

      this.recognition.onstart = () => {
        console.log("[v0] Content script: Speech recognition started")
        this.isListening = true

        // Recargar página cuando se aceptan permisos, excepto en Google Meet
        if (!globalWindow.location.href.includes("meet.google.com")) {
            const hasReloadedForPermissions = globalWindow.sessionStorage.getItem('speechPermissionReloaded')
            
            if (!hasReloadedForPermissions) {
            console.log("[v0] Microphone permission granted for first time, reloading page...")
            globalWindow.sessionStorage.setItem('speechPermissionReloaded', 'true')
            setTimeout(() => {
                globalWindow.location.reload()
            }, 1000)
            return // Evita ejecutar el resto del código
            }
        }


        this.sendMessageToPopup({ type: "recognition_started" })
      }

      this.recognition.onresult = (event) => {
        let finalTranscript = ""

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          if (result.isFinal) {
            finalTranscript += result[0].transcript
          }
        }

        if (finalTranscript.trim()) {
          this.accumulatedTranscript += " " + finalTranscript
          console.log("[v0] Content script: Accumulated transcript:", this.accumulatedTranscript)
          this.sendMessageToPopup({
            type: "transcript_received",
            transcript: finalTranscript,
            fullTranscript: this.accumulatedTranscript.trim(),
          })
        }
      }

      this.recognition.onerror = (event) => {
        console.error("[v0] Content script: Speech recognition error:", event.error)
        this.isListening = false
        this.sendMessageToPopup({
          type: "recognition_error",
          error: event.error,
        })
      }

      this.recognition.onend = () => {
        console.log("[v0] Content script: Speech recognition ended")
        this.isListening = false

        if (!this.manualStop) {
          console.log("[v0] Content script: Auto-restarting recognition")
          setTimeout(() => {
            if (!this.manualStop) {
              this.startRecognition()
            }
          }, 100)
        } else {
          this.sendMessageToPopup({ type: "recognition_ended" })
        }
      }
    } else {
      console.error("[v0] Content script: Speech recognition not supported")
    }
  }

  sendMessageToPopup(message) {
    chrome.runtime.sendMessage(message).catch((error) => {
      console.log("[v0] Content script: Could not send message to popup:", error)
    })
  }

  startRecognition() {
    if (this.recognition && !this.isListening) {
      try {
        this.manualStop = false
        this.accumulatedTranscript = ""
        this.recognition.start()
        console.log("[v0] Content script: Starting speech recognition")
      } catch (error) {
        console.error("[v0] Content script: Error starting recognition:", error)
        this.sendMessageToPopup({
          type: "recognition_error",
          error: error.message,
        })
      }
    }
  }

  stopRecognition() {
    if (this.recognition && this.isListening) {
      this.manualStop = true
      this.recognition.stop()
      console.log("[v0] Content script: Stopping speech recognition")
    }
  }
}

// Initialize speech recognition
const speechRecognition = new ContentSpeechRecognition()

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log("[v0] Content script received message:", request)

  if (request.action === "getPageInfo") {
    sendResponse({
      url: globalWindow.location.href,
      title: document.title,
      isGoogleMeet: globalWindow.location.href.includes("meet.google.com"),
    })
  } else if (request.type === "start_recognition") {
    speechRecognition.startRecognition()
    sendResponse({ success: true })
  } else if (request.type === "stop_recognition") {
    speechRecognition.stopRecognition()
    sendResponse({ success: true })
  }

  return true // Keep message channel open for async response
})

// Detect if we're on Google Meet and could potentially help with audio routing
if (globalWindow.location.href.includes("meet.google.com")) {
  console.log("Google Meet detected - Interview Assistant ready")
  // Could add specific Google Meet integration here in the future
  // For now, the extension works independently through the popup
}
