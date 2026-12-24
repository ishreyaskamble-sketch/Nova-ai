/* =========================================
   NOVA AI — V12 FORMATTING EDITION
   Markdown + KaTeX + Code Highlighting
   Cloudflare Workers AI
========================================= */

const API_URL = "https://nova-ai-backend.ishreyaskamble.workers.dev/";

const STORAGE_KEY = "nova_v12_conversations";

const $ = id => document.getElementById(id);

const messagesBox = $("messages");
const input = $("messageInput");
const sendButton = $("sendButton");
const stopButton = $("stopButton");
const welcome = $("welcome");
const historyList = $("historyList");
const chatArea = $("chatArea");

let conversations = [];
let currentChatId = null;
let currentMessages = [];
let controller = null;
let isGenerating = false;
let lastQuestion = "";

/* =========================================
   MARKDOWN CONFIGURATION
========================================= */

if (window.marked) {
  marked.setOptions({
    gfm: true,
    breaks: true,
    headerIds: false
  });
}

/* =========================================
   STORAGE
========================================= */

function saveConversations() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(conversations)
    );
  } catch (error) {
    console.error("Storage error:", error);
  }
}

function loadConversations() {
  try {
    conversations = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );

    if (!Array.isArray(conversations)) {
      conversations = [];
    }
  } catch {
    conversations = [];
  }

  renderHistory();
}

function createConversation() {
  const chat = {
    id: Date.now().toString(),
    title: "New conversation",
    messages: [],
    updatedAt: Date.now()
  };

  conversations.unshift(chat);

  currentChatId = chat.id;
  currentMessages = chat.messages;

  saveConversations();
  renderHistory();
  renderMessages();

  return chat;
}

function getCurrentChat() {
  return conversations.find(
    chat => chat.id === currentChatId
  );
}

/* =========================================
   HISTORY
========================================= */

function renderHistory() {
  historyList.innerHTML = "";

  conversations.forEach(chat => {
    const button = document.createElement("button");

    button.className =
      "history-item" +
      (chat.id === currentChatId ? " active" : "");

    button.textContent = "◈ " + chat.title;
    button.title = chat.title;

    button.addEventListener("click", () => {
      if (isGenerating) return;
      openConversation(chat.id);
    });

    historyList.appendChild(button);
  });
}

function openConversation(id) {
  const chat = conversations.find(c => c.id === id);

  if (!chat) return;

  currentChatId = id;
  currentMessages = chat.messages;

  renderHistory();
  renderMessages();

  $("sidebar").classList.remove("open");
}

function updateChatTitle(question) {
  const chat = getCurrentChat();

  if (!chat) return;

  if (chat.messages.filter(m => m.role === "user").length === 1) {
    chat.title = question.slice(0, 35) +
      (question.length > 35 ? "..." : "");
  }

  chat.updatedAt = Date.now();

  conversations.sort((a, b) => b.updatedAt - a.updatedAt);

  saveConversations();
  renderHistory();
}

/* =========================================
   SAFE MARKDOWN RENDERING
========================================= */

function formatAIResponse(text) {
  if (typeof text !== "string") {
    return "";
  }

  if (!window.marked || !window.DOMPurify) {
    return escapeHTML(text).replace(/\n/g, "<br>");
  }

  const rawHTML = marked.parse(text);

  return DOMPurify.sanitize(rawHTML, {
    USE_PROFILES: { html: true }
  });
}

function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

/* =========================================
   MATH RENDERING
========================================= */

function renderMath(element) {
  if (!window.renderMathInElement) return;

  try {
    renderMathInElement(element, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "\\(", right: "\\)", display: false },
        { left: "$", right: "$", display: false }
      ],
      throwOnError: false,
      strict: "ignore",
      ignoredTags: [
        "script", "noscript", "style",
        "textarea", "pre", "code"
      ]
    });
  } catch (error) {
    console.error("Math rendering error:", error);
  }
}

/* =========================================
   CODE HIGHLIGHTING
========================================= */

function highlightCode(element) {
  if (!window.hljs) return;

  element.querySelectorAll("pre code").forEach(block => {
    try {
      hljs.highlightElement(block);
    } catch (error) {
      console.error("Highlight error:", error);
    }
  });
}

/* =========================================
   MESSAGE CREATION
========================================= */

function createMessageElement(role, text, index) {
  const wrapper = document.createElement("article");

  wrapper.className = "message " + role;

  const header = document.createElement("div");
  header.className = "message-header";

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? "S" : "✦";

  const name = document.createElement("span");
  name.textContent = role === "user" ? "You" : "NOVA AI";

  header.append(avatar, name);

  const body = document.createElement("div");
  body.className = "message-body";

  if (role === "assistant") {
    body.innerHTML = formatAIResponse(text);

    renderMath(body);
    highlightCode(body);
  } else {
    body.textContent = text;
  }

  wrapper.append(header, body);

  if (role === "assistant") {
    const actions = document.createElement("div");
    actions.className = "message-actions";

    const copy = document.createElement("button");
    copy.textContent = "Copy";

    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = "Copied!";
        setTimeout(() => copy.textContent = "Copy", 1500);
      } catch {
        copy.textContent = "Copy unavailable";
      }
    });

    actions.appendChild(copy);

    if (index === currentMessages.length - 1) {
      const regenerate = document.createElement("button");
      regenerate.textContent = "↻ Regenerate";

      regenerate.addEventListener("click", regenerateAnswer);

      actions.appendChild(regenerate);
    }

    wrapper.appendChild(actions);
  }

  return wrapper;
}

/* =========================================
   RENDER ALL MESSAGES
========================================= */

function renderMessages() {
  messagesBox.innerHTML = "";

  welcome.style.display =
    currentMessages.length === 0 ? "block" : "none";

  currentMessages.forEach((message, index) => {
    messagesBox.appendChild(
      createMessageElement(
        message.role,
        message.content,
        index
      )
    );
  });

  scrollToBottom();
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    chatArea.scrollTop = chatArea.scrollHeight;
  });
}

/* =========================================
   LOADING INDICATOR
========================================= */

function showLoading() {
  const loading = document.createElement("div");

  loading.id = "novaLoading";
  loading.className = "message";

  loading.innerHTML = `
    <div class="message-header">
      <div class="message-avatar">✦</div>
      <span>NOVA AI</span>
    </div>
    <div class="typing">NOVA is thinking...</div>
  `;

  messagesBox.appendChild(loading);
  scrollToBottom();
}

function hideLoading() {
  $("novaLoading")?.remove();
}

/* =========================================
   RESPONSE EXTRACTION
========================================= */

function extractResponse(data) {
  if (typeof data === "string") return data;

  if (typeof data?.response === "string") {
    return data.response;
  }

  if (typeof data?.reply === "string") {
    return data.reply;
  }

  if (typeof data?.answer === "string") {
    return data.answer;
  }

  if (typeof data?.result === "string") {
    return data.result;
  }

  if (data?.choices?.[0]?.message?.content) {
    return data.choices[0].message.content;
  }

  if (Array.isArray(data?.content)) {
    return data.content
      .map(item => item.text || "")
      .join("\n");
  }

  return "";
}

/* =========================================
   SEND MESSAGE
========================================= */

async function sendMessage(retry = false) {
  if (isGenerating) return;

  const question = retry
    ? lastQuestion
    : input.value.trim();

  if (!question) return;

  if (!retry) {
    currentMessages.push({
      role: "user",
      content: question
    });

    lastQuestion = question;

    updateChatTitle(question);

    input.value = "";
    input.style.height = "auto";
  }

  renderMessages();

  isGenerating = true;
  controller = new AbortController();

  sendButton.disabled = true;
  stopButton.classList.add("visible");

  showLoading();

  try {
    const apiMessages = currentMessages.map(message => ({
      role: message.role,
      content: message.content
    }));

    const response = await fetch(API_URL, {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        messages: apiMessages
      }),

      signal: controller.signal
    });

    const data = await response.json();

    if (!response.ok || data.success === false) {
      throw new Error(
        data.error ||
        data.details ||
        `Server error ${response.status}`
      );
    }

    const answer = extractResponse(data);

    if (!answer.trim()) {
      throw new Error("AI returned an empty response.");
    }

    currentMessages.push({
      role: "assistant",
      content: answer
    });

    const chat = getCurrentChat();

    if (chat) {
      chat.messages = currentMessages;
      chat.updatedAt = Date.now();
    }

    saveConversations();
    renderMessages();

  } catch (error) {
    if (error.name === "AbortError") {
      return;
    }

    console.error("NOVA error:", error);

    const errorMessage =
      "I couldn't get a response from the AI server.\n\n" +
      "**Error:** " + error.message +
      "\n\nPlease check your Worker connection and try again.";

    currentMessages.push({
      role: "assistant",
      content: errorMessage
    });

    renderMessages();
    saveConversations();

  } finally {
    hideLoading();

    isGenerating = false;
    controller = null;

    sendButton.disabled = false;
    stopButton.classList.remove("visible");

    input.focus();
  }
}

/* =========================================
   REGENERATE
========================================= */

function regenerateAnswer() {
  if (isGenerating) return;

  const last = currentMessages[currentMessages.length - 1];

  if (last?.role === "assistant") {
    currentMessages.pop();
  }

  const previous = currentMessages[currentMessages.length - 1];

  if (previous?.role !== "user") return;

  lastQuestion = previous.content;

  sendMessage(true);
}

/* =========================================
   STOP GENERATION
========================================= */

stopButton.addEventListener("click", () => {
  if (controller) {
    controller.abort();
  }
});

/* =========================================
   NEW CHAT
========================================= */

function newChat() {
  if (isGenerating) return;

  createConversation();

  $("sidebar").classList.remove("open");
  input.focus();
}

$("newChat").addEventListener("click", newChat);

$("clearButton").addEventListener("click", () => {
  if (isGenerating) return;

  if (!currentChatId) return;

  currentMessages = [];

  const chat = getCurrentChat();

  if (chat) {
    chat.messages = [];
    chat.title = "New conversation";
  }

  saveConversations();
  renderMessages();
  renderHistory();
});

/* =========================================
   SEND BUTTON
========================================= */

sendButton.addEventListener("click", () => {
  sendMessage();
});

input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

input.addEventListener("input", () => {
  input.style.height = "auto";

  input.style.height =
    Math.min(input.scrollHeight, 150) + "px";
});

/* =========================================
   SUGGESTIONS
========================================= */

document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt;
    sendMessage();
  });
});

/* =========================================
   THEME
========================================= */

$("themeButton").addEventListener("click", () => {
  document.body.classList.toggle("light");

  try {
    localStorage.setItem(
      "nova_theme",
      document.body.classList.contains("light")
        ? "light"
        : "dark"
    );
  } catch {}
});

/* =========================================
   MOBILE SIDEBAR
========================================= */

$("menuButton").addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

/* =========================================
   INITIALIZATION
========================================= */

window.addEventListener("load", () => {
  loadConversations();

  const savedTheme = localStorage.getItem("nova_theme");

  if (savedTheme === "light") {
    document.body.classList.add("light");
  }

  if (conversations.length > 0) {
    openConversation(conversations[0].id);
  } else {
    createConversation();
  }

  input.focus();
});
