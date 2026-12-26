/* =====================================================
   NOVA AI V23 — EVOLUTION CORE
   Chat + Images + Voice + Files + Memory + Missions
   Evolution Lab + Backend Monitoring
===================================================== */

"use strict";

/* CONFIGURATION */

const API_URL = "https://nova-ai-backend.ishreyaskamble.workers.dev";

const MEMORY_KEY = "nova_v21_memories";
const MISSION_KEY = "nova_v21_missions";

const $ = id => document.getElementById(id);

let conversation = [];
let attachments = [];
let isSending = false;
let isGeneratingImage = false;
let isImageMode = false;
let recognition = null;
let backendInfo = null;

const pages = {
  chat: ["AI Studio", "Your intelligent workspace"],
  thinking: ["Intelligence Center", "Explore NOVA activity"],
  missions: ["Mission Control", "Your goals and progress"],
  memory: ["Project Memory", "Your saved project information"],
  evolution: ["Evolution Lab", "Improve NOVA through controlled updates"],
  status: ["System Monitor", "Monitor your NOVA connection"]
};

/* =====================================================
   UTILITIES
===================================================== */

function readStorage(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error("Storage error:", error);
    notify("Could not save data. Browser storage may be full.");
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function formatMessage(value) {
  let safe = escapeHTML(value);

  safe = safe.replace(/```([\s\S]*?)```/g, (_, code) =>
    `<pre><code>${code.trim()}</code></pre>`
  );

  safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*(.*?)\*/g, "<em>$1</em>");

  return safe
    .split("\n")
    .map(line => `<p>${line || "&nbsp;"}</p>`)
    .join("");
}

function notify(message) {
  const container = $("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;

  container.appendChild(toast);

  setTimeout(() => toast.remove(), 3500);
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function safeDate(timestamp) {
  return new Date(timestamp).toLocaleDateString();
}

/* =====================================================
   NAVIGATION
===================================================== */

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    openPage(button.dataset.page);
  });
});

function openPage(page) {
  if (!pages[page]) return;

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  document.querySelectorAll(".page").forEach(section => {
    section.classList.toggle(
      "active",
      section.id === `page-${page}`
    );
  });

  setText("pageTitle", pages[page][0]);

  const subtitle = document.querySelector(".topbar-subtitle");
  if (subtitle) subtitle.textContent = pages[page][1];

  if (page === "thinking") renderThinking();
  if (page === "missions") renderMissions();
  if (page === "memory") renderMemories();
  if (page === "status") checkBackend();
  if (page === "evolution") updateEvolutionStats();

  const sidebar = $("sidebar");
  if (sidebar) sidebar.classList.remove("open");
}

/* MOBILE MENU */

$("menuToggle")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
});

/* =====================================================
   CHAT DISPLAY
===================================================== */

function addMessage(role, text, imageUrls = []) {
  $("welcomeArea").style.display = "none";

  const container = $("chatMessages");

  const message = document.createElement("div");
  message.className = `message ${role}`;
  message.innerHTML = formatMessage(text);

  imageUrls.forEach(url => {
    const image = document.createElement("img");
    image.src = url;
    image.alt = "Attached image";
    image.loading = "lazy";
    message.appendChild(image);
  });

  container.appendChild(message);
  container.scrollTop = container.scrollHeight;

  return message;
}

function addTyping() {
  const container = $("chatMessages");
  const typing = document.createElement("div");

  typing.className = "message assistant";

  const indicator = document.createElement("div");
  indicator.className = "typing-indicator";

  for (let i = 0; i < 3; i++) {
    indicator.appendChild(document.createElement("span"));
  }

  typing.textContent = "NOVA is thinking...";
  typing.appendChild(indicator);

  container.appendChild(typing);
  container.scrollTop = container.scrollHeight;

  return typing;
}

function getSavedMemoryContext() {
  return readStorage(MEMORY_KEY)
    .slice(-10)
    .map(item => item.text)
    .join("\n");
}

function updateChatScroll() {
  const container = $("chatMessages");
  container.scrollTop = container.scrollHeight;
}

/* =====================================================
   CHAT / IMAGE MODE
===================================================== */

$("chatModeButton").addEventListener("click", () => {
  isImageMode = false;

  $("chatModeButton").classList.add("active");
  $("imageModeButton").classList.remove("active");

  $("userInput").placeholder = "Ask NOVA anything...";
});

$("imageModeButton").addEventListener("click", () => {
  isImageMode = true;

  $("imageModeButton").classList.add("active");
  $("chatModeButton").classList.remove("active");

  $("userInput").placeholder = "Describe the image you want NOVA to create...";
  $("userInput").focus();
});

/* =====================================================
   AI IMAGE GENERATION
===================================================== */

async function generateImage(promptOverride = "") {
  if (isGeneratingImage || isSending) return;

  const input = $("userInput");
  const prompt = (promptOverride || input.value).trim();

  if (!prompt) {
    notify("Enter an image description first.");
    input.focus();
    return;
  }

  isGeneratingImage = true;

  $("sendButton").disabled = true;

  addMessage("user", "🎨 Create image: " + prompt);

  const loading = addMessage(
    "assistant",
    "NOVA is creating your image. This may take a little time..."
  );

  input.value = "";
  input.style.height = "auto";

  try {
    const response = await fetch(`${API_URL}/image`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt,
        width: 1024,
        height: 768
      })
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || !result.success || !result.image) {
      throw new Error(
        result.details ||
        result.error ||
        `Image server error (${response.status})`
      );
    }

    loading.remove();

    const mimeType = result.mimeType || "image/png";

    const imageData = result.image.startsWith("data:")
      ? result.image
      : `data:${mimeType};base64,${result.image}`;

    const message = addMessage(
      "assistant",
      "✦ Your image is ready!"
    );

    const image = document.createElement("img");
    image.className = "nova-generated-image";
    image.src = imageData;
    image.alt = prompt;

    message.appendChild(image);

    const actions = document.createElement("div");
    actions.className = "nova-image-actions";

    const downloadButton = document.createElement("button");
    downloadButton.type = "button";
    downloadButton.textContent = "⬇ Save Image";

    downloadButton.addEventListener("click", () => {
      const link = document.createElement("a");
      link.href = imageData;
      link.download = `nova-image-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    });

    actions.appendChild(downloadButton);
    message.appendChild(actions);

    updateChatScroll();
    notify("Image generated successfully.");

  } catch (error) {
    loading.remove();

    addMessage(
      "assistant",
      "Image generation failed.\n\nError: " + error.message
    );

    console.error("NOVA image error:", error);

  } finally {
    isGeneratingImage = false;
    $("sendButton").disabled = false;
    input.focus();
  }
}

/* =====================================================
   AI CHAT
===================================================== */

async function sendMessage() {
  if (isSending || isGeneratingImage) return;

  const input = $("userInput");
  const userText = input.value.trim();

  if (isImageMode) {
    await generateImage();
    return;
  }

  const imageRequest =
    /^(?:please\s+)?(?:generate|create|draw|make)\s+(?:(?:me|an?)\s+)*(?:image|picture|photo|illustration|artwork)\b/i;

  if (
    userText &&
    attachments.length === 0 &&
    imageRequest.test(userText)
  ) {
    const prompt =
      userText.replace(imageRequest, "").trim() || userText;

    await generateImage(prompt);
    return;
  }

  if (!userText && attachments.length === 0) return;

  const currentAttachments = [...attachments];

  const imageUrls = currentAttachments
    .filter(item => item.type === "image")
    .map(item => item.url);

  let documentText = "";

  currentAttachments.forEach(item => {
    if (item.extractedText) {
      documentText +=
        `\n\n[Attached file: ${item.name}]\n${item.extractedText}`;
    }
  });

  let messageForAI =
    userText || "Please examine my attached document.";

  if (documentText) {
    messageForAI +=
      "\n\nPlease use this file content:\n" + documentText;
  }

  if (imageUrls.length) {
    messageForAI +=
      "\n\nThe user attached an image. Image understanding may not be supported by this backend.";
  }

  const displayText = userText ||
    "Attached " + currentAttachments.map(item => item.name).join(", ");

  addMessage("user", displayText, imageUrls);

  conversation.push({
    role: "user",
    content: messageForAI
  });

  input.value = "";
  input.style.height = "auto";

  clearAttachments();

  isSending = true;
  $("sendButton").disabled = true;

  const typing = addTyping();

  try {
    const memoryContext = getSavedMemoryContext();

    let messagesToSend = conversation.slice(-12);

    if (memoryContext) {
      messagesToSend = [
        {
          role: "system",
          content:
            "You are NOVA AI. Use these saved project memories when relevant:\n" +
            memoryContext
        },
        ...messagesToSend
      ];
    }

    const response = await fetch(`${API_URL}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: messagesToSend
      })
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.details ||
        result.error ||
        `Server error ${response.status}`
      );
    }

    const reply =
      result.reply ||
      result.response ||
      result.result?.response ||
      result.result?.reply;

    if (typeof reply !== "string" || !reply.trim()) {
      throw new Error("The AI server returned an empty response.");
    }

    typing.remove();

    conversation.push({
      role: "assistant",
      content: reply
    });

    addMessage("assistant", reply);

  } catch (error) {
    typing.remove();

    addMessage(
      "assistant",
      "I couldn't get a response from the AI server.\n\nError: " +
      error.message
    );

    console.error("NOVA chat error:", error);

  } finally {
    isSending = false;
    $("sendButton").disabled = false;
    input.focus();

    updateThinkingStats();
  }
}

/* CHAT BUTTONS */

$("sendButton").addEventListener("click", sendMessage);

$("userInput").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

$("userInput").addEventListener("input", event => {
  event.target.style.height = "auto";
  event.target.style.height =
    Math.min(event.target.scrollHeight, 160) + "px";
});

/* NEW CHAT */

$("newChatButton").addEventListener("click", () => {
  conversation = [];

  $("chatMessages").innerHTML = "";
  $("welcomeArea").style.display = "";

  $("userInput").value = "";
  $("userInput").style.height = "auto";

  clearAttachments();
  openPage("chat");

  notify("New conversation started.");
});

/* SUGGESTIONS */

document.querySelectorAll(".suggestion-card").forEach(button => {
  button.addEventListener("click", () => {
    $("userInput").value = button.dataset.prompt || "";
    isImageMode = false;

    $("chatModeButton").classList.add("active");
    $("imageModeButton").classList.remove("active");

    sendMessage();
  });
});

/* =====================================================
   FILE UPLOAD
===================================================== */

$("fileInput").addEventListener("change", async event => {
  const files = Array.from(event.target.files || []);

  for (const file of files) {
    try {
      await processFile(file);
      notify(`${file.name} attached.`);
    } catch (error) {
      notify(`${file.name}: ${error.message}`);
    }
  }

  event.target.value = "";
});

async function processFile(file) {
  const maxSize = 8 * 1024 * 1024;

  if (file.size > maxSize) {
    throw new Error("Maximum file size is 8 MB.");
  }

  if (attachments.some(item => item.name === file.name)) {
    return;
  }

  const extension = file.name.split(".").pop().toLowerCase();

  const item = {
    name: file.name,
    type: "document",
    extractedText: "",
    url: null
  };

  if (file.type.startsWith("image/")) {
    item.type = "image";
    item.url = URL.createObjectURL(file);
    attachments.push(item);
    renderFileStatus();
    return;
  }

  if (extension === "pdf" || file.type === "application/pdf") {
    if (!window.pdfjsLib) {
      throw new Error("PDF reader could not load.");
    }

    const buffer = await file.arrayBuffer();

    const pdf = await pdfjsLib.getDocument({
      data: new Uint8Array(buffer)
    }).promise;

    let extracted = "";

    for (
      let pageNumber = 1;
      pageNumber <= pdf.numPages;
      pageNumber++
    ) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();

      extracted +=
        `\n[Page ${pageNumber}]\n` +
        content.items.map(part => part.str).join(" ");

      if (extracted.length > 20000) {
        extracted = extracted.slice(0, 20000);
        extracted += "\n[Document text shortened]";
        break;
      }
    }

    if (!extracted.trim()) {
      throw new Error("No selectable text found in this PDF.");
    }

    item.extractedText = extracted;
    attachments.push(item);
    renderFileStatus();
    return;
  }

  const supported = ["txt", "md", "csv", "json"];

  if (
    supported.includes(extension) ||
    file.type.startsWith("text/")
  ) {
    const content = await file.text();

    item.extractedText = content.slice(0, 20000);

    if (content.length > 20000) {
      item.extractedText += "\n[File shortened]";
    }

    attachments.push(item);
    renderFileStatus();
    return;
  }

  throw new Error("Unsupported file type.");
}

function renderFileStatus() {
  const count = attachments.length;

  setText(
    "fileStatus",
    count
      ? `${count} file(s) attached`
      : "Ready for your next idea."
  );
}

function clearAttachments() {
  attachments.forEach(item => {
    if (item.url) URL.revokeObjectURL(item.url);
  });

  attachments = [];
  renderFileStatus();
}

/* =====================================================
   VOICE INPUT
===================================================== */

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onstart = () => {
    $("voiceButton").classList.add("recording");
    setText("fileStatus", "Listening...");
  };

  recognition.onresult = event => {
    let finalText = "";

    for (
      let i = event.resultIndex;
      i < event.results.length;
      i++
    ) {
      if (event.results[i].isFinal) {
        finalText += event.results[i][0].transcript;
      }
    }

    if (finalText) {
      const input = $("userInput");
      input.value = (input.value + " " + finalText).trim();
      input.dispatchEvent(new Event("input"));
    }
  };

  recognition.onerror = event => {
    notify("Voice input error: " + event.error);
  };

  recognition.onend = () => {
    $("voiceButton").classList.remove("recording");
    renderFileStatus();
  };

  $("voiceButton").addEventListener("click", () => {
    try {
      recognition.start();
    } catch {
      try {
        recognition.stop();
      } catch {}
    }
  });

} else {
  $("voiceButton").addEventListener("click", () => {
    notify("Voice input is not supported in this browser.");
  });
}

/* =====================================================
   PROJECT MEMORY
===================================================== */

$("saveMemoryButton").addEventListener("click", () => {
  const input = $("memoryInput");
  const value = input.value.trim();

  if (!value) {
    notify("Enter some memory first.");
    return;
  }

  const memories = readStorage(MEMORY_KEY);

  memories.push({
    id: Date.now(),
    text: value
  });

  saveStorage(MEMORY_KEY, memories);

  input.value = "";

  renderMemories();
  updateThinkingStats();

  notify("Memory saved.");
});

function renderMemories() {
  const memories = readStorage(MEMORY_KEY);
  const container = $("memoryList");

  setText("memoryCount", `${memories.length} memories`);

  if (!memories.length) {
    container.innerHTML =
      '<p class="empty-state">No memories saved yet.</p>';
    return;
  }

  container.innerHTML = "";

  memories.forEach(memory => {
    const item = document.createElement("div");
    item.className = "memory-item";

    const content = document.createElement("span");
    content.textContent = memory.text;

    const button = document.createElement("button");
    button.textContent = "Delete";
    button.addEventListener("click", () => {
      const updated = readStorage(MEMORY_KEY).filter(
        entry => entry.id !== memory.id
      );

      saveStorage(MEMORY_KEY, updated);
      renderMemories();
      updateThinkingStats();
      notify("Memory deleted.");
    });

    item.append(content, button);
    container.appendChild(item);
  });
}

/* =====================================================
   MISSION CONTROL
===================================================== */

$("addMissionButton").addEventListener("click", addMission);

$("missionInput").addEventListener("keydown", event => {
  if (event.key === "Enter") addMission();
});

function addMission() {
  const input = $("missionInput");
  const value = input.value.trim();

  if (!value) {
    notify("Enter a mission name.");
    return;
  }

  const missions = readStorage(MISSION_KEY);

  missions.push({
    id: Date.now(),
    title: value,
    completed: false
  });

  saveStorage(MISSION_KEY, missions);

  input.value = "";

  renderMissions();
  updateThinkingStats();

  notify("Mission created.");
}

function renderMissions() {
  const missions = readStorage(MISSION_KEY);
  const container = $("missionList");

  setText("missionCount", `${missions.length} missions`);

  if (!missions.length) {
    container.innerHTML =
      '<p class="empty-state">No missions created yet.</p>';
    return;
  }

  container.innerHTML = "";

  missions.forEach(mission => {
    const item = document.createElement("div");

    item.className =
      "mission-item" + (mission.completed ? " completed" : "");

    const title = document.createElement("span");
    title.textContent = mission.title;

    const complete = document.createElement("button");
    complete.textContent = mission.completed ? "Undo" : "Complete";

    complete.addEventListener("click", () => {
      const updated = readStorage(MISSION_KEY);
      const target = updated.find(m => m.id === mission.id);

      if (target) target.completed = !target.completed;

      saveStorage(MISSION_KEY, updated);
      renderMissions();
      updateThinkingStats();
    });

    const remove = document.createElement("button");
    remove.textContent = "Delete";

    remove.addEventListener("click", () => {
      const updated = readStorage(MISSION_KEY).filter(
        m => m.id !== mission.id
      );

      saveStorage(MISSION_KEY, updated);
      renderMissions();
      updateThinkingStats();
    });

    item.append(title, complete, remove);
    container.appendChild(item);
  });
}

/* =====================================================
   INTELLIGENCE CENTER
===================================================== */

function updateThinkingStats() {
  const userMessages = conversation.filter(
    item => item.role === "user"
  ).length;

  const missions = readStorage(MISSION_KEY);
  const memories = readStorage(MEMORY_KEY);

  setText("thinkingMessages", String(userMessages));
  setText("thinkingMissions", String(missions.length));
  setText("thinkingMemories", String(memories.length));
  setText(
    "thinkingStatus",
    backendInfo ? "ONLINE" : "--"
  );

  updateEvolutionStats();
}

function renderThinking() {
  updateThinkingStats();

  const container = $("thinkingActivity");
  container.innerHTML = "";

  if (!conversation.length) {
    container.innerHTML =
      '<p class="empty-state">Start chatting with NOVA to see activity here.</p>';
    return;
  }

  conversation
    .filter(item => item.role === "user")
    .slice(-10)
    .reverse()
    .forEach(item => {
      const row = document.createElement("div");
      row.className = "diagnostic-list";

      const paragraph = document.createElement("p");
      paragraph.textContent = item.content.slice(0, 200);

      row.appendChild(paragraph);
      container.appendChild(row);
    });

  setText(
    "thinkingNotes",
    `You have ${userMessagesCount()} user messages, ` +
    `${readStorage(MISSION_KEY).length} missions and ` +
    `${readStorage(MEMORY_KEY).length} saved memories.`
  );
}

function userMessagesCount() {
  return conversation.filter(item => item.role === "user").length;
}

/* =====================================================
   EVOLUTION LAB
===================================================== */

function updateEvolutionStats() {
  setText("testStatus", "READY");
  setText("thinkingMessages", String(userMessagesCount()));
  setText("thinkingMissions", String(readStorage(MISSION_KEY).length));
  setText("thinkingMemories", String(readStorage(MEMORY_KEY).length));
}

$("analyzeEvolutionButton").addEventListener("click", analyzeEvolution);

async function analyzeEvolution() {
  const input = $("evolutionInput");
  const request = input.value.trim();

  if (!request) {
    notify("Describe an improvement first.");
    return;
  }

  const button = $("analyzeEvolutionButton");
  const results = $("evolutionResults");

  button.disabled = true;
  button.textContent = "Analysing...";

  results.innerHTML = "";

  const loading = document.createElement("p");
  loading.className = "empty-state";
  loading.textContent = "NOVA is analysing your improvement request...";
  results.appendChild(loading);

  try {
    const prompt = `
You are NOVA AI's software improvement analyst.

Analyse this requested improvement:

${request}

Provide:
1. Problem or opportunity.
2. Proposed improvement.
3. Files likely to be affected.
4. Potential risks.
5. How to test the change.
6. How to roll back if the test fails.

Important:
- Do not claim that code has been changed.
- Do not claim that a test has been run.
- Do not deploy or modify any live files.
- Clearly label this as a proposal.
- Keep the answer practical and beginner-friendly.
`;

    const response = await fetch(`${API_URL}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: [
          {
            role: "user",
            content: prompt
          }
        ]
      })
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.details || result.error || "Analysis failed.");
    }

    const reply =
      result.reply ||
      result.response ||
      result.result?.response ||
      result.result?.reply;

    if (typeof reply !== "string" || !reply.trim()) {
      throw new Error("The AI returned an empty analysis.");
    }

    loading.remove();

    const proposal = document.createElement("div");
    proposal.className = "message assistant";
    proposal.innerHTML =
      "<strong>✦ IMPROVEMENT PROPOSAL — NOT YET APPLIED</strong>" +
      formatMessage(reply);

    results.appendChild(proposal);

    setText("testStatus", "ANALYSED");
    notify("Improvement analysis completed.");

  } catch (error) {
    loading.textContent = "Analysis failed: " + error.message;
    console.error("Evolution error:", error);

  } finally {
    button.disabled = false;
    button.textContent = "✦ Analyse Improvement";
  }
}

/* =====================================================
   SYSTEM MONITOR
===================================================== */

async function checkBackend() {
  const started = Date.now();

  setText("connectionStatus", "Checking connection...");
  setText("serverStatus", "Checking server...");
  setText("serverMessage", "Connecting to NOVA core.");

  try {
    const response = await fetch(API_URL, {
      method: "GET",
      cache: "no-store"
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.error || `HTTP ${response.status}`);
    }

    backendInfo = result;

    const elapsed = Date.now() - started;

    setText("connectionStatus", "Backend connected");
    setText("topStatus", "CORE ONLINE");
    setText("serverStatus", "NOVA CORE ONLINE");
    setText("serverMessage", "Successfully connected to Cloudflare Workers AI.");

    setText("chatModelStatus", result.models?.chat || "Available");
    setText("imageModelStatus", result.models?.image || "Available");
    setText("backendVersion", result.version || "Unknown");
    setText("responseTime", `${elapsed} ms`);

    setText("thinkingStatus", "ONLINE");

    const dot = $("statusDot");
    if (dot) {
      dot.style.background = "var(--green)";
    }

    renderDiagnostics([
      ["Backend connection", "ONLINE"],
      ["Chat endpoint", "AVAILABLE"],
      ["Image endpoint", "AVAILABLE"],
      ["AI binding", "SERVER REPORTS ONLINE"],
      ["Worker version", result.version || "Unknown"],
      ["Response time", `${elapsed} ms`]
    ]);

  } catch (error) {
    backendInfo = null;

    setText("connectionStatus", "Connection failed");
    setText("topStatus", "CORE OFFLINE");
    setText("serverStatus", "CONNECTION FAILED");
    setText("serverMessage", error.message);
    setText("thinkingStatus", "OFFLINE");

    const dot = $("statusDot");
    if (dot) {
      dot.style.background = "var(--danger)";
    }

    renderDiagnostics([
      ["Backend connection", "FAILED"],
      ["Error", error.message]
    ]);

    console.error("Backend status error:", error);
  }
}

function renderDiagnostics(items) {
  const container = $("diagnosticList");
  container.innerHTML = "";

  items.forEach(([label, value]) => {
    const row = document.createElement("div");

    const name = document.createElement("span");
    name.textContent = label;

    const status = document.createElement("span");
    status.className = "check-value";
    status.textContent = value;

    row.append(name, status);
    container.appendChild(row);
  });
}

$("refreshStatusButton").addEventListener("click", () => {
  checkBackend();
  notify("Refreshing system diagnostics...");
});

/* =====================================================
   INITIALIZATION
===================================================== */

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

renderMissions();
renderMemories();
renderFileStatus();
updateThinkingStats();
checkBackend();

console.log("NOVA AI V23 Evolution Core initialized.");
