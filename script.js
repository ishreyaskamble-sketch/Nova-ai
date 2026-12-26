/* =========================================
   NOVA AI V22 — CHAT + IMAGE + VOICE + FILES
========================================= */

const API_URL = "https://nova-ai-backend.ishreyaskamble.workers.dev";
const MEMORY_KEY = "nova_v21_memories";
const MISSION_KEY = "nova_v21_missions";

const $ = id => document.getElementById(id);

let conversation = [];
let attachments = [];
let isSending = false;
let isGeneratingImage = false;
let recognition = null;

const pages = {
  chat: ["AI Chat", "Your intelligent workspace"],
  thinking: ["Thinking Map", "Explore your conversation activity"],
  missions: ["Mission Mode", "Your goals and progress"],
  memory: ["Project Memory", "Your saved project notes"],
  status: ["System Status", "Monitor your NOVA connection"]
};

/* STORAGE */

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}

function saveStorage(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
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
  safe = safe.replace(/\n/g, "<br>");

  return safe;
}

/* NAVIGATION */

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    openPage(button.dataset.page);
  });
});

function openPage(page) {
  if (!pages[page]) return;

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  document.querySelectorAll(".page").forEach(section => {
    section.classList.toggle(
      "active-page",
      section.id === `page-${page}`
    );
  });

  $("pageTitle").textContent = pages[page][0];
  $("pageSubtitle").textContent = pages[page][1];

  if (page === "thinking") renderThinking();
  if (page === "missions") renderMissions();
  if (page === "memory") renderMemories();
}

/* CHAT DISPLAY */

function addMessage(role, text, imageUrls = []) {
  const welcome = $("welcome");
  if (welcome) welcome.style.display = "none";

  const container = $("messages");
  const message = document.createElement("div");

  message.className = `message ${role}`;
  message.innerHTML = formatMessage(text);

  if (imageUrls.length) {
    const imageContainer = document.createElement("div");
    imageContainer.className = "message-attachments";

    imageUrls.forEach(url => {
      const img = document.createElement("img");
      img.src = url;
      img.alt = "Attached image preview";
      imageContainer.appendChild(img);
    });

    message.appendChild(imageContainer);
  }

  container.appendChild(message);
  container.scrollTop = container.scrollHeight;

  return message;
}

function addTyping() {
  const container = $("messages");
  const typing = document.createElement("div");

  typing.className = "message assistant typing";
  typing.textContent = "NOVA is thinking...";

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

/* =========================================
   AI IMAGE GENERATION
========================================= */

(function setupImageGeneration() {
  const sendButton = $("sendButton");
  const input = $("messageInput");

  if (!sendButton || !input) {
    console.warn("NOVA image controls not found.");
    return;
  }

  const style = document.createElement("style");
  style.id = "nova-image-styles";

  style.textContent = `
    .nova-image-button {
      border: 1px solid var(--border-color, #777);
      border-radius: 12px;
      padding: 10px 14px;
      margin-right: 8px;
      cursor: pointer;
      font: inherit;
      font-weight: 600;
      background: var(--card-bg, #f2f2f2);
      color: var(--text-color, #222);
    }

    .nova-image-button:disabled {
      opacity: .55;
      cursor: wait;
    }

    .nova-generated-image {
      display: block;
      width: min(100%, 720px);
      height: auto;
      border-radius: 14px;
      margin-top: 12px;
      border: 1px solid rgba(128,128,128,.25);
    }

    .nova-image-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 10px;
    }

    .nova-image-actions button {
      border: 1px solid rgba(128,128,128,.35);
      border-radius: 9px;
      padding: 8px 12px;
      cursor: pointer;
      font: inherit;
    }
  `;

  document.head.appendChild(style);

  const imageButton = document.createElement("button");

  imageButton.type = "button";
  imageButton.id = "generateImageButton";
  imageButton.className = "nova-image-button";
  imageButton.textContent = "🎨 Create Image";

  sendButton.insertAdjacentElement("beforebegin", imageButton);

  async function generateImage(promptOverride = "") {
    if (isGeneratingImage) return;

    const prompt = (promptOverride || input.value).trim();

    if (!prompt) {
      input.focus();
      input.placeholder = "Describe the image you want...";
      return;
    }

    isGeneratingImage = true;

    imageButton.disabled = true;
    imageButton.textContent = "⏳ Generating...";
    sendButton.disabled = true;

    addMessage("user", "🎨 Generate an image: " + prompt);

    const loading = addMessage(
      "assistant",
      "NOVA is creating your image. Please wait..."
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
        "Your image is ready!"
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

      $("messages").scrollTop = $("messages").scrollHeight;

    } catch (error) {
      loading.remove();

      addMessage(
        "assistant",
        "Image generation failed.\n\n" +
        "Error: " + error.message +
        "\n\nCheck your Cloudflare /image endpoint."
      );

    } finally {
      isGeneratingImage = false;
      imageButton.disabled = false;
      imageButton.textContent = "🎨 Create Image";
      sendButton.disabled = isSending;
      input.focus();
    }
  }

  imageButton.addEventListener("click", () => generateImage());

  // Allow chat to trigger image generation automatically.
  window.novaGenerateImage = generateImage;

  input.addEventListener("keydown", event => {
    if (
      event.key === "Enter" &&
      event.shiftKey &&
      event.ctrlKey
    ) {
      event.preventDefault();
      generateImage();
    }
  });
})();

/* =========================================
   NORMAL AI CHAT
========================================= */

async function sendMessage() {
  if (isSending) return;

  const input = $("messageInput");
  const userText = input.value.trim();

  // Detect image requests typed directly into chat.
  const imageRequest =
    /^(?:please\s+)?(?:generate|create|draw|make)\s+(?:(?:me|an?)\s+)*(?:image|picture|photo|illustration|artwork)\b/i;

  if (
    userText &&
    attachments.length === 0 &&
    imageRequest.test(userText)
  ) {
    if (typeof window.novaGenerateImage === "function") {
      await window.novaGenerateImage(
        userText.replace(imageRequest, "").trim() || userText
      );
      return;
    }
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
      "\n\nPlease use the following file content:\n" +
      documentText;
  }

  if (imageUrls.length) {
    messageForAI +=
      "\n\nThe user attached image file(s). " +
      "Image understanding may not be supported by this backend.";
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
            "You are NOVA AI, a helpful AI assistant. " +
            "Use these saved memories when relevant:\n" +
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
        result.error ||
        result.message ||
        `Server error ${response.status}`
      );
    }

    const reply =
      result.reply ||
      result.response ||
      result.result?.response ||
      result.result?.reply;

    if (!reply || typeof reply !== "string") {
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
      "I couldn't get a response from the AI server.\n\n" +
      "Error: " + error.message
    );

  } finally {
    isSending = false;
    $("sendButton").disabled = false;
    $("messageInput").focus();
    updateThinkingStats();
  }
}

/* CHAT BUTTONS */

$("sendButton").addEventListener("click", sendMessage);

$("messageInput").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

$("messageInput").addEventListener("input", event => {
  event.target.style.height = "auto";
  event.target.style.height =
    Math.min(event.target.scrollHeight, 160) + "px";
});

$("newChat").addEventListener("click", () => {
  conversation = [];
  attachments = [];

  $("messages").innerHTML = "";
  $("welcome").style.display = "";

  clearAttachments();

  $("messageInput").value = "";
  openPage("chat");
});

/* SUGGESTIONS */

document.querySelectorAll(".suggestion-card").forEach(button => {
  button.addEventListener("click", () => {
    $("messageInput").value = button.dataset.prompt;
    sendMessage();
  });
});

/* =========================================
   FILE UPLOAD
========================================= */

$("uploadButton").addEventListener("click", () => {
  $("fileInput").click();
});

$("fileInput").addEventListener("change", async event => {
  const files = Array.from(event.target.files || []);

  for (const file of files) {
    try {
      await processFile(file);
    } catch (error) {
      alert(`${file.name}: ${error.message}`);
    }
  }

  event.target.value = "";
  renderAttachments();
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

      const pageText = content.items
        .map(part => part.str)
        .join(" ");

      extracted += `\n[Page ${pageNumber}]\n${pageText}`;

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
    return;
  }

  const supportedExtensions = ["txt", "md", "csv", "json"];

  if (
    supportedExtensions.includes(extension) ||
    file.type.startsWith("text/")
  ) {
    const text = await file.text();

    item.extractedText = text.slice(0, 20000);

    if (text.length > 20000) {
      item.extractedText += "\n[File shortened]";
    }

    attachments.push(item);
    return;
  }

  throw new Error(
    "Unsupported file type. Try PDF, TXT, MD, CSV, JSON or an image."
  );
}

function renderAttachments() {
  const container = $("attachmentList");
  container.innerHTML = "";

  attachments.forEach((item, index) => {
    const chip = document.createElement("div");
    chip.className = "attachment-chip";

    const icon = item.type === "image" ? "🖼️" :
      item.name.toLowerCase().endsWith(".pdf") ? "📕" : "📄";

    chip.innerHTML = `
      <span>${icon}</span>
      <span class="file-name">${escapeHTML(item.name)}</span>
      <button type="button" aria-label="Remove file">×</button>
    `;

    chip.querySelector("button").addEventListener("click", () => {
      removeAttachment(index);
    });

    container.appendChild(chip);
  });
}

function removeAttachment(index) {
  const item = attachments[index];

  if (item?.url) {
    URL.revokeObjectURL(item.url);
  }

  attachments.splice(index, 1);
  renderAttachments();
}

function clearAttachments() {
  attachments.forEach(item => {
    if (item.url) URL.revokeObjectURL(item.url);
  });

  attachments = [];
  renderAttachments();
}

/* =========================================
   MICROPHONE
========================================= */

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onstart = () => {
    $("micButton").classList.add("recording");
    $("voiceStatus").textContent = "Listening...";
  };

  recognition.onresult = event => {
    let finalText = "";
    let interimText = "";

    for (
      let i = event.resultIndex;
      i < event.results.length;
      i++
    ) {
      if (event.results[i].isFinal) {
        finalText += event.results[i][0].transcript;
      } else {
        interimText += event.results[i][0].transcript;
      }
    }

    if (finalText) {
      const input = $("messageInput");

      input.value =
        (input.value + " " + finalText).trim();

      input.dispatchEvent(new Event("input"));
    }

    $("voiceStatus").textContent =
      interimText ? "Hearing: " + interimText : "Voice captured";
  };

  recognition.onerror = event => {
    $("voiceStatus").textContent =
      event.error === "not-allowed"
        ? "Microphone permission denied"
        : "Voice input error: " + event.error;
  };

  recognition.onend = () => {
    $("micButton").classList.remove("recording");

    setTimeout(() => {
      $("voiceStatus").textContent = "";
    }, 2500);
  };

  $("micButton").addEventListener("click", () => {
    try {
      recognition.start();
    } catch {
      recognition.stop();
    }
  });

  $("voiceSupport").textContent = "AVAILABLE";
  $("voiceSupport").className = "good";

} else {
  $("voiceSupport").textContent = "NOT SUPPORTED";
  $("voiceSupport").className = "muted";

  $("micButton").addEventListener("click", () => {
    alert("Voice input is not supported. Try Chrome.");
  });
}

/* =========================================
   THINKING MAP
========================================= */

function updateThinkingStats() {
  const questions = conversation.filter(
    item => item.role === "user"
  ).length;

  $("thinkingMessages").textContent = conversation.length;
  $("thinkingQuestions").textContent = questions;
  $("thinkingMemories").textContent =
    readStorage(MEMORY_KEY).length;
}

function renderThinking() {
  updateThinkingStats();

  const container = $("thinkingContent");

  const userMessages = conversation.filter(
    item => item.role === "user"
  );

  if (!userMessages.length) {
    container.textContent =
      "Start chatting with NOVA to build your Thinking Map.";
    return;
  }

  container.innerHTML = userMessages.map(item =>
    `<div class="item-card"><p>${escapeHTML(item.content.slice(0, 180))}</p></div>`
  ).join("");
}

/* =========================================
   MISSION MODE
========================================= */

$("addMission").addEventListener("click", () => {
  const input = $("missionInput");
  const value = input.value.trim();

  if (!value) return;

  const missions = readStorage(MISSION_KEY);

  missions.push({
    id: Date.now(),
    title: value,
    completed: false
  });

  saveStorage(MISSION_KEY, missions);

  input.value = "";
  renderMissions();
});

function renderMissions() {
  const missions = readStorage(MISSION_KEY);
  const container = $("missionList");

  if (!missions.length) {
    container.innerHTML =
      '<div class="empty-state">No missions yet. Create your first mission above.</div>';
    return;
  }

  container.innerHTML = missions.map(mission => `
    <div class="item-card ${mission.completed ? "completed" : ""}">
      <p class="item-title">${escapeHTML(mission.title)}</p>
      <div>
        <button data-complete="${mission.id}">
          ${mission.completed ? "Undo" : "Complete"}
        </button>
        <button data-delete="${mission.id}">Delete</button>
      </div>
    </div>
  `).join("");

  container.querySelectorAll("[data-complete]").forEach(button => {
    button.addEventListener("click", () => {
      const list = readStorage(MISSION_KEY);

      const item = list.find(
        m => m.id === Number(button.dataset.complete)
      );

      if (item) item.completed = !item.completed;

      saveStorage(MISSION_KEY, list);
      renderMissions();
    });
  });

  container.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => {
      const list = readStorage(MISSION_KEY).filter(
        m => m.id !== Number(button.dataset.delete)
      );

      saveStorage(MISSION_KEY, list);
      renderMissions();
    });
  });
}

/* =========================================
   PROJECT MEMORY
========================================= */

$("saveMemory").addEventListener("click", () => {
  const input = $("memoryInput");
  const value = input.value.trim();

  if (!value) return;

  const memories = readStorage(MEMORY_KEY);

  memories.push({
    id: Date.now(),
    text: value
  });

  saveStorage(MEMORY_KEY, memories);

  input.value = "";

  renderMemories();
  updateThinkingStats();
});

function renderMemories() {
  const memories = readStorage(MEMORY_KEY);
  const container = $("memoryList");

  if (!memories.length) {
    container.innerHTML =
      '<div class="empty-state">No saved memories yet.</div>';
    return;
  }

  container.innerHTML = memories.map(memory => `
    <div class="item-card">
      <p>${escapeHTML(memory.text)}</p>
      <button data-delete-memory="${memory.id}">Delete</button>
    </div>
  `).join("");

  container.querySelectorAll("[data-delete-memory]").forEach(button => {
    button.addEventListener("click", () => {
      const updated = readStorage(MEMORY_KEY).filter(
        item => item.id !== Number(button.dataset.deleteMemory)
      );

      saveStorage(MEMORY_KEY, updated);

      renderMemories();
      updateThinkingStats();
    });
  });
}

/* =========================================
   BACKEND STATUS
========================================= */

$("testBackend").addEventListener("click", async () => {
  const button = $("testBackend");
  const status = $("backendStatus");
  const details = $("backendDetails");

  button.disabled = true;
  button.textContent = "Testing...";

  status.textContent = "CHECKING";
  status.className = "muted";
  details.textContent = "";

  try {
    const response = await fetch(API_URL, {
      method: "GET"
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    status.textContent = "ONLINE";
    status.className = "good";

    details.textContent =
      `Connected to ${result.name || "NOVA backend"} · ` +
      `Version ${result.version || "Unknown"}`;

  } catch (error) {
    status.textContent = "OFFLINE / ERROR";
    status.className = "muted";
    details.textContent = error.message;

  } finally {
    button.disabled = false;
    button.textContent = "Test backend connection";
  }
});

/* =========================================
   INITIALIZATION
========================================= */

$("pdfSupport").textContent =
  window.pdfjsLib ? "AVAILABLE" : "NOT LOADED";

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

renderMissions();
renderMemories();
updateThinkingStats();

console.log("NOVA AI V22 initialized.");
