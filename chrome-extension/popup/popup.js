class InterviewAssistant {
  constructor() {
    this.recognition = null
    this.isListening = false
    this.manualStop = false
    this.apiKey = ""
    this.fullTranscript = ""

    this.initializeElements()
    this.initializeSpeechRecognition()
    this.loadApiKey()
    this.bindEvents()
  }

  initializeElements() {
    this.startBtn = document.getElementById("startBtn")
    this.stopBtn = document.getElementById("stopBtn")
    this.clearBtn = document.getElementById("clearBtn")
    this.speakBtn = document.getElementById("speakBtn")

    this.recordingBadge = document.getElementById("recordingBadge")
    this.processingBadge = document.getElementById("processingBadge")
    this.correctingBadge = document.getElementById("correctingBadge")
    this.interactionBadge = document.getElementById("interactionBadge")

    this.spanishSection = document.getElementById("spanishSection")
    this.correctedSection = document.getElementById("correctedSection")
    this.responseSection = document.getElementById("responseSection")

    this.spanishText = document.getElementById("spanishText")
    this.correctedText = document.getElementById("correctedText")
    this.responseText = document.getElementById("responseText")

    this.apiKeyInput = document.getElementById("apiKey")
    this.saveApiKeyBtn = document.getElementById("saveApiKey")
  }

  initializeSpeechRecognition() {
    console.log("[v0] Speech recognition will be handled by content script")
    this.setupMessageListener()
  }

  setupMessageListener() {
    const chrome = window.chrome // Declare chrome variable
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      console.log("[v0] Popup received message:", message)

      switch (message.type) {
        case "recognition_started":
          this.isListening = true
          this.fullTranscript = ""
          this.clearAll()
          this.updateUI()
          break
        case "recognition_ended":
          this.isListening = false
          if (this.fullTranscript && this.isEnglishText(this.fullTranscript)) {
            console.log("[v0] Popup: Processing final transcript on stop:", this.fullTranscript)
            this.correctTranscript(this.fullTranscript)
          }
          this.updateUI()
          break
        case "recognition_error":
          this.handleRecognitionError(message.error)
          break
        case "transcript_received":
          if (message.fullTranscript) {
            this.fullTranscript = message.fullTranscript
            console.log("[v0] Popup: Updated full transcript:", this.fullTranscript)
            // Show intermediate results in corrected text area
            if (this.isEnglishText(this.fullTranscript)) {
              this.correctedText.textContent = this.fullTranscript
              this.correctedSection.classList.remove("hidden")
            }
          }
          break
      }
    })
  }

  handleRecognitionError(error) {
    console.error("[v0] Recognition error:", error)
    this.isListening = false
    this.updateUI()

    if (error === "not-allowed") {
      this.showNotification("Microphone access denied. Please allow microphone access for this website.", "error")
    } else {
      this.showNotification(`Speech Recognition Error: ${error}`, "error")
    }
  }

  bindEvents() {
    this.startBtn.addEventListener("click", () => this.startListening())
    this.stopBtn.addEventListener("click", () => this.stopListening())
    this.clearBtn.addEventListener("click", () => this.clearAll())
    this.speakBtn.addEventListener("click", () => this.speakResponse())
    this.saveApiKeyBtn.addEventListener("click", () => this.saveApiKey())

    // Copy buttons
    document.querySelectorAll(".copy-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const type = e.target.dataset.copy
        this.copyToClipboard(type)
      })
    })
  }

  async loadApiKey() {
    try {
      const chrome = window.chrome // Declare chrome variable
      if (typeof chrome !== "undefined" && chrome.storage) {
        const result = await chrome.storage.local.get(["groqApiKey"])
        if (result.groqApiKey) {
          this.apiKey = result.groqApiKey
          this.apiKeyInput.value = "••••••••••••••••"
        }
      }
    } catch (error) {
      console.error("Error loading API key:", error)
    }
  }

  async saveApiKey() {
    const apiKey = this.apiKeyInput.value.trim()
    if (apiKey && !apiKey.includes("•")) {
      try {
        const chrome = window.chrome // Declare chrome variable
        if (typeof chrome !== "undefined" && chrome.storage) {
          await chrome.storage.local.set({ groqApiKey: apiKey })
          this.apiKey = apiKey
          this.apiKeyInput.value = "••••••••••••••••"
          this.showNotification("API Key saved successfully!", "success")
        }
      } catch (error) {
        console.error("Error saving API key:", error)
        this.showNotification("Error saving API key", "error")
      }
    }
  }

  isEnglishText(text) {
    const englishWords = [
      "the",
      "and",
      "or",
      "but",
      "in",
      "on",
      "at",
      "to",
      "for",
      "of",
      "with",
      "by",
      "about",
      "can",
      "you",
      "your",
      "what",
      "how",
      "when",
      "where",
      "why",
      "tell",
      "me",
      "experience",
      "work",
      "project",
      "technology",
      "code",
      "develop",
    ]
    const spanishWords = [
      "el",
      "la",
      "de",
      "que",
      "y",
      "en",
      "un",
      "es",
      "se",
      "no",
      "te",
      "lo",
      "le",
      "da",
      "su",
      "por",
      "son",
      "con",
      "para",
      "al",
      "hola",
      "como",
      "estas",
      "bien",
      "gracias",
      "bueno",
      "muy",
      "todo",
      "hacer",
      "tiempo",
    ]

    const words = text.toLowerCase().split(/\s+/)
    let englishCount = 0
    let spanishCount = 0

    words.forEach((word) => {
      if (englishWords.includes(word)) englishCount++
      if (spanishWords.includes(word)) spanishCount++
    })

    return (
      englishCount >= spanishCount ||
      /\b(javascript|typescript|react|nextjs|node|api|database|frontend|backend|fullstack|developer|programming|coding|framework|library)\b/i.test(
        text,
      )
    )
  }

  async correctTranscript(rawText) {
    if (!rawText.trim() || !this.apiKey) return

    this.correctingBadge.classList.remove("hidden")

    try {
      const response = await this.callGroqAPI("correct", { rawText })
      const correctedText = response.correctedText

      this.correctedText.textContent = correctedText
      this.correctedSection.classList.remove("hidden")

      this.processTranscript(correctedText)
    } catch (error) {
      console.error("Error correcting transcript:", error)
      this.correctedText.textContent = rawText
      this.correctedSection.classList.remove("hidden")
      this.processTranscript(rawText)
    } finally {
      this.correctingBadge.classList.add("hidden")
    }
  }

  async processTranscript(text) {
    if (!text.trim() || !this.apiKey) return

    this.processingBadge.classList.remove("hidden")

    try {
      const response = await this.callGroqAPI("analyze", { transcript: text })

      this.spanishText.textContent = response.spanishTranslation
      this.responseText.textContent = response.response

      this.spanishSection.classList.remove("hidden")
      this.responseSection.classList.remove("hidden")

      // Update interaction badge
      if (response.type !== "unknown") {
        this.interactionBadge.textContent = response.type === "question" ? "Question Detected" : "Presentation Request"
        this.interactionBadge.className = `badge ${response.type === "question" ? "badge-primary" : "badge-secondary"}`
        this.interactionBadge.classList.remove("hidden")
      }
    } catch (error) {
      console.error("Error processing transcript:", error)
      this.showNotification("Failed to analyze speech. Please check your API key.", "error")
    } finally {
      this.processingBadge.classList.add("hidden")
    }
  }

  async callGroqAPI(endpoint, data) {
    const prompts = {
      correct: `You are an expert technical transcription corrector for programming interviews.

IMPORTANT: Only correct words that are clearly technical terms in a programming context. Do NOT change words that are used in normal conversation.

CONTEXT ANALYSIS STEPS:

1. Look for technical keywords in the surrounding text (JavaScript, backend, frontend, API, database, framework, library, etc.)

2. If technical context is present, prioritize technical interpretations of homophones

3. Consider the logical flow of a programming interview

4. When uncertain between technical and non-technical interpretation, prefer the technical version in interview contexts

HOMOPHONE CORRECTIONS (words that sound similar but have different technical meanings):

- "not projects" → "Node projects" (when discussing backend development)

- "not year" → "Node projects" (when discussing backend development, projects, development, experiences)

- "not yes" → "Node.js" (when discussing about development, projects, development, experiences)

- "no js" → "Node.js" (when discussing JavaScript runtime, projects, development, experiences)

- "react hooks" vs "react books" → "React hooks" (when discussing React)

- "express server" vs "express yourself" → "Express server" (when discussing Node.js)

- "angular material" vs "angular material" → "Angular Material" (when discussing UI)

- "view model" vs "view model" → "ViewModel" (when discussing MVVM)

- "get hub" → "GitHub" (when discussing version control)

- "bit bucket" → "Bitbucket" (when discussing repositories)

- "dock her" → "Docker" (when discussing containers)

- "cube earn it is" → "Kubernetes" (when discussing orchestration)

- "my sequel" → "MySQL" (when discussing databases)

- "post grass" → "Postgres" (when discussing databases)

- "mongo db" → "MongoDB" (when discussing NoSQL)

- "redis" vs "read this" → "Redis" (when discussing caching)

- "elastic search" → "Elasticsearch" (when discussing search engines)

- "apache" vs "a patch" → "Apache" (when discussing web servers)

- "nginx" vs "engine x" → "Nginx" (when discussing web servers)

- "aws" vs "a w s" → "AWS" (when discussing cloud)

- "azure" vs "a sure" → "Azure" (when discussing Microsoft cloud)

- "gcp" vs "g c p" → "GCP" (when discussing Google cloud)

- "firebase" vs "fire base" → "Firebase" (when discussing Google services)

- "netlify" vs "net lift" → "Netlify" (when discussing hosting)

- "vercel" vs "ver cell" → "Vercel" (when discussing deployment)

- "heroku" vs "hero coup" → "Heroku" (when discussing hosting)


EXPANDED TECHNICAL TERMS TO CORRECT:

Languages: "java script" → "JavaScript", "type script" → "TypeScript", "python" → "Python", "java" → "Java", "c sharp" → "C#", "c plus plus" → "C++", "go lang" → "Go", "rust" → "Rust", "swift" → "Swift", "kotlin" → "Kotlin", "dart" → "Dart", "php" → "PHP", "ruby" → "Ruby", "scala" → "Scala", "clojure" → "Clojure"

Frameworks: "next js" → "NextJS", "react" → "React", "view js" → "Vue.js", "angular" → "Angular", "svelte" → "Svelte", "express" → "Express", "fast api" → "FastAPI", "django" → "Django", "flask" → "Flask", "spring boot" → "Spring Boot", "laravel" → "Laravel", "rails" → "Rails", "asp net" → "ASP.NET"

Databases: "sequel" → "SQL", "my sequel" → "MySQL", "post grass" → "PostgreSQL", "mongo db" → "MongoDB", "redis" → "Redis", "cassandra" → "Cassandra", "dynamo db" → "DynamoDB", "firebase" → "Firebase", "supabase" → "Supabase"

Libraries: "lodash" → "Lodash", "jquery" → "jQuery", "bootstrap" → "Bootstrap", "tailwind" → "Tailwind", "material ui" → "Material-UI", "ant design" → "Ant Design", "chakra ui" → "Chakra UI", "styled components" → "styled-components", "emotion" → "Emotion"

Tools: "web pack" → "Webpack", "vite" → "Vite", "parcel" → "Parcel", "babel" → "Babel", "eslint" → "ESLint", "prettier" → "Prettier", "jest" → "Jest", "cypress" → "Cypress", "playwright" → "Playwright", "storybook" → "Storybook"


CMS: "wordpress" → "WordPress", "drupal" → "Drupal", "joomla" → "Joomla", "strapi" → "Strapi", "contentful" → "Contentful", "sanity" → "Sanity", "ghost" → "Ghost"


CONTEXTUAL CORRECTION EXAMPLES:

- "Tell me about your not projects" → "Tell me about your Node projects" (interview context)

- "I don't like not projects" → keep as "not projects" (opinion context)

- "Can you express your thoughts" → keep as "express your thoughts" (conversation)

- "I use express for my API" → "I use Express for my API" (technical context)

- "I react quickly to changes" → keep as "react quickly" (behavioral)

- "I use react for frontend" → "I use React for frontend" (technical context)


CONFIDENCE INSTRUCTION:

When uncertain between technical and non-technical interpretation, prefer the technical version in interview contexts. Programming interviews typically focus on technical topics, so technical interpretations are more likely to be correct.

Examples of what TO correct:
- "next js" or "next day" → "NextJS" (when discussing frameworks)
- "type script" → "TypeScript" (when discussing languages) 
- "no js" → "Node.js" (when discussing backend)
- "react" → "React" (when discussing frameworks)
- "view js" → "Vue.js" (when discussing frameworks)
- "angular" → "Angular" (when discussing frameworks)
- "sequel" → "SQL" (when discussing databases)

Examples of what NOT to correct:
- "see you next day" → keep as "see you next day" (not technical)
- "express your feelings" → keep as "express your feelings" (not technical)
- "I react quickly" → keep as "I react quickly" (not technical)

Analyze the context first. Only apply corrections when the text is clearly about programming, frameworks, or technical topics.

Original text: "${data.rawText}"

Return ONLY the corrected text with proper technical terminology when appropriate. If no technical terms are detected, return the original text unchanged:`,

      analyze: `You are a Senior Software Engineer with 10+ years of experience dominating the complete technological ecosystem:

LANGUAGES: JavaScript/TypeScript, Python, Java, C#, Go, Rust, PHP, Ruby, Swift, Kotlin, C++, Scala, Elixir

FRONTEND: React, Vue, Angular, Svelte, Next.js, Nuxt, Gatsby, HTML5/CSS3, Tailwind, Bootstrap, Material-UI, Webpack, Vite

BACKEND: Node.js, Express, Fastify, Django, Flask, Spring Boot, .NET Core, Laravel, Ruby on Rails, ASP.NET

MOBILE: React Native, Flutter, Swift (iOS), Kotlin (Android), Xamarin, Ionic

DATABASES: PostgreSQL, MySQL, MongoDB, Redis, Elasticsearch, Cassandra, DynamoDB, Neo4j, InfluxDB

CLOUD & DEVOPS: AWS, Azure, GCP, Docker, Kubernetes, Terraform, Jenkins, GitLab CI, GitHub Actions, Ansible

CMS & E-COMMERCE: WordPress, Drupal, Strapi, Contentful, Shopify, Magento, WooCommerce

DATA & AI: Pandas, NumPy, TensorFlow, PyTorch, Apache Spark, Kafka, Airflow, Jupyter, Power BI

ARCHITECTURE: Microservices, Event-driven, CQRS, DDD, Clean Architecture, Serverless, GraphQL, REST APIs

TESTING: Jest, Cypress, Selenium, JUnit, PyTest, Postman, k6

INSTRUCTIONS:
1. First, provide a Spanish translation of the input text
2. Determine if this is a "question" or "presentation" request  
3. Provide a detailed technical response as a Senior Software Engineer with expertise across all technology domains

INPUT TEXT: "${data.transcript}"

RESPOND IN THIS EXACT FORMAT:
SPANISH_TRANSLATION: [Spanish translation here]
INTERACTION_TYPE: [question or presentation]
TECHNICAL_RESPONSE: [Provide a professional, confident, and technical answer in English. The response should demonstrate deep technical expertise, include specific technologies and frameworks, show problem-solving approach and best practices, mention real-world scenarios and challenges you've solved, be confident but collaborative, around 3-4 sentences with technical depth, ready to speak out loud in an interview]`,
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: prompts[endpoint] }],
        temperature: 0.7,
      }),
    })

    if (!response.ok) {
      throw new Error(`API call failed: ${response.statusText}`)
    }

    const result = await response.json()
    const content = result.choices[0].message.content

    if (endpoint === "correct") {
      return { correctedText: content.trim() }
    } else {
      const spanishMatch = content.match(/SPANISH_TRANSLATION:\s*(.+?)(?=\n|INTERACTION_TYPE:|$)/s)
      const typeMatch = content.match(/INTERACTION_TYPE:\s*(.+?)(?=\n|TECHNICAL_RESPONSE:|$)/s)
      const responseMatch = content.match(/TECHNICAL_RESPONSE:\s*(.+?)$/s)

      return {
        spanishTranslation: spanishMatch ? spanishMatch[1].trim() : content.substring(0, 100),
        type: typeMatch
          ? typeMatch[1].trim().toLowerCase().includes("question")
            ? "question"
            : "presentation"
          : "question",
        response: responseMatch ? responseMatch[1].trim() : content.substring(content.length - 500),
      }
    }
  }

  async startListening() {
    if (!this.apiKey) {
      this.showNotification("Please set your Groq API key first", "error")
      return
    }

    try {
      this.manualStop = false
      this.fullTranscript = ""
      this.clearAll()

      const chrome = window.chrome
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true })
      if (tabs.length === 0) {
        this.showNotification("No active tab found", "error")
        return
      }

      try {
        await chrome.tabs.sendMessage(tabs[0].id, { type: "start_recognition" })
      } catch (connectionError) {
        console.log("[v0] Connection error, trying to reload content script...")
        // Try to inject content script if it's not loaded
        await chrome.scripting.executeScript({
          target: { tabId: tabs[0].id },
          files: ["content/content.js"],
        })
        // Wait a bit and try again
        setTimeout(async () => {
          try {
            await chrome.tabs.sendMessage(tabs[0].id, { type: "start_recognition" })
          } catch (retryError) {
            this.showNotification("Please refresh the page and try again", "error")
          }
        }, 500)
      }
    } catch (error) {
      console.error("[v0] Error starting recognition:", error)
      this.showNotification("Could not start speech recognition. Please refresh the page and try again.", "error")
    }
  }

  async stopListening() {
    try {
      this.manualStop = true

      const chrome = window.chrome // Declare chrome variable
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true })
      if (tabs.length > 0) {
        await chrome.tabs.sendMessage(tabs[0].id, { type: "stop_recognition" })
      }

      setTimeout(() => {
        this.fullTranscript = ""
      }, 1000)
    } catch (error) {
      console.error("[v0] Error stopping recognition:", error)
    }
  }

  clearAll() {
    this.spanishText.textContent = ""
    this.correctedText.textContent = ""
    this.responseText.textContent = ""

    this.spanishSection.classList.add("hidden")
    this.correctedSection.classList.add("hidden")
    this.responseSection.classList.add("hidden")
    this.interactionBadge.classList.add("hidden")
  }

  speakResponse() {
    const text = this.responseText.textContent
    if (text && "speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = "en-US"
      utterance.rate = 0.9
      window.speechSynthesis.speak(utterance)
    }
  }

  copyToClipboard(type) {
    let text = ""
    switch (type) {
      case "spanish":
        text = this.spanishText.textContent
        break
      case "corrected":
        text = this.correctedText.textContent
        break
      case "response":
        text = this.responseText.textContent
        break
    }

    if (text) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          this.showNotification("Copied to clipboard!", "success")
        })
        .catch((error) => {
          console.error("Error copying to clipboard:", error)
          this.showNotification("Error copying to clipboard", "error")
        })
    }
  }

  updateUI() {
    this.startBtn.disabled = this.isListening
    this.stopBtn.disabled = !this.isListening

    if (this.isListening) {
      this.recordingBadge.classList.remove("hidden")
    } else {
      this.recordingBadge.classList.add("hidden")
    }
  }

  showDetailedPermissionError() {
    const errorMessage = `🎤 MICROPHONE ACCESS REQUIRED

To enable microphone access:
1. Right-click the extension icon
2. Select "This can read and change site data"
3. Choose "On all sites" or "When you click the extension"

Or manually:
1. Go to chrome://settings/content/microphone
2. Find this extension and set to "Allow"

Then restart the extension!`

    console.log(errorMessage)
    this.showNotification("Microphone access needed. Check console for setup instructions.", "error")
  }

  showNotification(message, type) {
    console.log(`${type.toUpperCase()}: ${message}`)

    // Also try to show in the UI if possible
    const notification = document.createElement("div")
    notification.className = `notification ${type}`
    notification.textContent = message
    notification.style.cssText = `
      position: fixed;
      top: 10px;
      right: 10px;
      padding: 10px;
      border-radius: 4px;
      color: white;
      z-index: 1000;
      max-width: 300px;
      font-size: 12px;
    `

    if (type === "error") notification.style.backgroundColor = "#dc3545"
    if (type === "success") notification.style.backgroundColor = "#28a745"
    if (type === "info") notification.style.backgroundColor = "#17a2b8"

    document.body.appendChild(notification)

    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification)
      }
    }, 5000)
  }
}

// Initialize the extension when popup opens
document.addEventListener("DOMContentLoaded", () => {
  new InterviewAssistant()
})
