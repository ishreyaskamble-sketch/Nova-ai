/* ==========================================
   NOVA AI — FRONTEND
   Developer: Shreyas Kamble
   ========================================== */

const API_URL = "https://nova-ai-backend.ishreyaskamble.workers.dev/";

const app = document.getElementById("novaApp");
const composer = document.getElementById("composer");
const input = document.getElementById("messageInput");
const messagesElement = document.getElementById("messages");
const welcomeScreen = document.getElementById("welcomeScreen");
const historyBox = document.getElementById("historyBox");
const chatScroll = document.getElementById("chatScroll");
const sendButton = document.getElementById("sendButton");
const stopButton = document.getElementById("stopButton");
const fileInput = document.getElementById("fileInput");
const attachmentPreview = document.getElementById("attachmentPreview");
const attachmentName = document.getElementById("attachmentName");

const STORAGE_KEY = "nova_rebuild_chats_v1";
const THEME_KEY = "nova_rebuild_theme_v1";

let chats = loadChats();
let currentChatId = null;
let controller = null;
let isGenerating = false;
let attachedText = null;
let attachedFileName = "";
let recognition = null;

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveChats() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}

function getCurrentChat() {
  return chats.find(chat => chat.id === currentChatId);
}

function createChat() {
  const chat = {
    id: makeId(),
    title: "New conversation",
    messages: [],
    updatedAt: Date.now()
  };

  chats.unshift(chat);
  currentChatId = chat.id;
  saveChats();
  renderChat();
  renderHistory();
  input.focus();
}

function ensureChat() {
  if (!getCurrentChat()) createChat();
  return getCurrentChat();
}

function renderHistory() {
  historyBox.innerHTML = "";

  if (!chats.length) {
    historyBox.innerHTML = '<div class="history-empty">Your conversations will appear here.</div>';
    return;
  }

  chats.forEach(chat => {
    const row = document.createElement("div");
    row.className = "history-item";

    const open = document.createElement("button");
    open.className = "history-open" + (chat.id === currentChatId ? " selected" : "");
    open.textContent = chat.title || "New conversation";
    open.title = chat.title || "New conversation";
    open.addEventListener("click", () => {
      if (isGenerating) stopGeneration();
      currentChatId = chat.id;
      renderChat();
      renderHistory();
      closeSidebar();
    });

    const menu = document.createElement("button");
    menu.className = "history-menu";
    menu.textContent = "···";
    menu.title = "Conversation options";
    menu.addEventListener("click", () => {
      const choice = prompt(
        "Type R to rename this chat or D to delete it.",
        "R"
      );

      if (!choice) return;

      if (choice.toLowerCase() === "r") {
        const newName = prompt("Enter a new conversation name:", chat.title);
        if (newName && newName.trim()) {
          chat.title = newName.trim().slice(0, 70);
          saveChats();
          renderHistory();
        }
      } else if (choice.toLowerCase() === "d") {
        if (confirm("Delete this conversation?")) {
          chats = chats.filter(item => item.id !== chat.id);
          if (currentChatId === chat.id) {
            currentChatId = chats[0]?.id || null;
          }
          saveChats();
          if (!currentChatId) createChat();
          else renderChat();
          renderHistory();
        }
      }
    });

    row.append(open, menu);
    historyBox.appendChild(row);
  });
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

function formatMessage(text) {
  let safe = escapeHTML(text);

  const codeBlocks = [];
  safe = safe.replace(/```([\s\S]*?)```/g, (_, code) => {
    const token = `%%CODEBLOCK${codeBlocks.length}%%`;
    codeBlocks.push(`<pre><code>${code.trim()}</code></pre>`);
    return token;
  });

  safe = safe.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  safe = safe.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  safe = safe.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  safe = safe.replace(/^# (.+)$/gm, "<h1>$1</h1>");
  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*(.*?)\*/g, "<em>$1</em>");

  const lines = safe.split("\n");
  const output = [];
  let listOpen = false;

  for (const line of lines) {
    const trimmed = line.trim();

    if (/^[-*] /.test(trimmed)) {
      if (!listOpen) {
        output.push("<ul>");
        listOpen = true;
      }
      output.push(`<li>${trimmed.slice(2)}</li>`);
    } else {
      if (listOpen) {
        output.push("</ul>");
        listOpen = false;
      }

      if (!trimmed) {
        output.push("");
      } else if (/^<h[1-3]>/.test(trimmed) || /^%%CODEBLOCK\d+%%$/.test(trimmed)) {
        output.push(trimmed);
      } else {
        output.push(`<p>${trimmed}</p>`);
      }
    }
  }

  if (listOpen) output.push("</ul>");

  let html = output.join("");
  codeBlocks.forEach((block, index) => {
    html = html.replace(`%%CODEBLOCK${index}%%`, block);
  });

  return html;
}

function addMessage(role, content) {
  const chat = ensureChat();
  chat.messages.push({ role, content, time: Date.now() });
  chat.updatedAt = Date.now();

  if (role === "user" && chat.title === "New conversation") {
    chat.title = content.replace(/\s+/g, " ").slice(0, 42) || "New conversation";
  }

  saveChats();
  renderHistory();
  renderChat();
}

function renderChat() {
  const chat = getCurrentChat();

  messagesElement.innerHTML = "";

  if (!chat || !chat.messages.length) {
    welcomeScreen.hidden = false;
    return;
  }

  welcomeScreen.hidden = true;

  chat.messages.forEach((message, index) => {
    const row = document.createElement("article");
    row.className = `message-row ${message.role}`;

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = message.role === "user" ? "Y" : "✦";

    const content = document.createElement("div");
    content.className = "message-content";

    const author = document.createElement("div");
    author.className = "message-author";
    author.textContent = message.role === "user" ? "You" : "NOVA";

    const text = document.createElement("div");
    text.className = "message-text";
    text.innerHTML = formatMessage(message.content);

    content.append(author, text);

    if (message.role === "assistant") {
      const actions = document.createElement("div");
      actions.className = "message-actions";

      const copy = document.createElement("button");
      copy.className = "message-action";
      copy.textContent = "Copy";
      copy.addEventListener("click", () => copyText(message.content, copy));

      const read = document.createElement("button");
      read.className = "message-action";
      read.textContent = "Read aloud";
      read.addEventListener("click", () => speakText(message.content));

      actions.append(copy, read);

      if (index === chat.messages.length - 1) {
        const regenerate = document.createElement("button");
        regenerate.className = "message-action";
        regenerate.textContent = "Regenerate";
        regenerate.addEventListener("click", regenerateLastAnswer);
        actions.appendChild(regenerate);
      }

      content.appendChild(actions);
    }

    row.append(avatar, content);
    messagesElement.appendChild(row);
  });

  scrollToBottom();
}

function showTyping() {
  const row = document.createElement("div");
  row.className = "message-row assistant";
  row.id = "typingRow";
  row.innerHTML = `
    <div class="message-avatar">✦</div>
    <div class="message-content">
      <div class="message-author">NOVA</div>
      <div class="typing-indicator"><span></span><span></span><span></span></div>
    </div>`;
  messagesElement.appendChild(row);
  scrollToBottom();
}

function removeTyping() {
  document.getElementById("typingRow")?.remove();
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    chatScroll.scrollTop = chatScroll.scrollHeight;
  });
}

function setGenerating(value) {
  isGenerating = value;
  sendButton.disabled = value;
  stopButton.hidden = !value;
  sendButton.innerHTML = value ? "…" : "<span>↑</span>";
}

function extractAnswer(data) {
  if (typeof data === "string") return data;

  const candidates = [
    data?.response,
    data?.answer,
    data?.text,
    data?.output,
    data?.result?.response,
    data?.result?.answer,
    data?.result?.output,
    data?.result?.text,
    data?.choices?.[0]?.message?.content,
    data?.result?.choices?.[0]?.message?.content
  ];

  const answer = candidates.find(value => typeof value === "string" && value.trim());
  return answer || "";
}

async function requestAI() {
  const chat = getCurrentChat();
  if (!chat) return;

  controller = new AbortController();
  setGenerating(true);
  showTyping();

  try {
    const conversation = chat.messages.slice(-12).map(message => ({
      role: message.role,
      content: message.content
    }));

    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: conversation,
        stream: false
      }),
      signal: controller.signal
    });

    const raw = await response.text();

    if (!response.ok) {
      let detail = raw;
      try {
        const errorData = JSON.parse(raw);
        detail = errorData.error || errorData.message || raw;
      } catch {}
      throw new Error(`Server error ${response.status}: ${detail}`);
    }

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error("The server did not return valid JSON.");
    }

    const answer = extractAnswer(data);

    if (!answer) {
      throw new Error("The server returned an empty answer. Check your Cloudflare Worker response format.");
    }

    removeTyping();
    addMessage("assistant", answer);

  } catch (error) {
    removeTyping();

    if (error.name === "AbortError") return;

    addMessage(
      "assistant",
      `I couldn't get a response from the AI server.\n\n**Error:** ${error.message}\n\nCheck that your Cloudflare Worker is deployed and that its POST endpoint accepts a JSON body containing a \`messages\` array.`
    );
  } finally {
    controller = null;
    setGenerating(false);
  }
}

function stopGeneration() {
  if (controller) controller.abort();
  removeTyping();
  setGenerating(false);
}

async function sendMessage(textOverride) {
  if (isGenerating) return;

  let text = (typeof textOverride === "string" ? textOverride : input.value).trim();

  if (attachedText) {
    const fileContext = `\n\n[Attached text file: ${attachedFileName}]\n${attachedText}`;
    text = (text || "Please read this attached text file and help me understand it.") + fileContext;
  }

  if (!text) return;

  ensureChat();
  addMessage("user", text);

  input.value = "";
  input.style.height = "auto";
  clearAttachment();

  await requestAI();
}

async function regenerateLastAnswer() {
  if (isGenerating) return;

  const chat = getCurrentChat();
  if (!chat || !chat.messages.length) return;

  if (chat.messages[chat.messages.length - 1].role === "assistant") {
    chat.messages.pop();
  }

  if (chat.messages[chat.messages.length - 1]?.role !== "user") return;

  saveChats();
  renderChat();
  await requestAI();
}

async function copyText(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      const old = button.textContent;
      button.textContent = "Copied!";
      setTimeout(() => button.textContent = old, 1200);
    }
  } catch {
    alert("Copy failed. Please select and copy the text manually.");
  }
}

function getTranscript() {
  const chat = getCurrentChat();
  if (!chat) return "NOVA AI conversation";

  return [
    `NOVA AI — ${chat.title}`,
    `Created by Shreyas Kamble`,
    "",
    ...chat.messages.map(message =>
      `${message.role === "user" ? "YOU" : "NOVA"}:\n${message.content}\n`
    )
  ].join("\n");
}

function downloadChat() {
  const blob = new Blob([getTranscript()], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "nova-conversation.txt";
  link.click();
  URL.revokeObjectURL(url);
}

async function shareChat() {
  const text = getTranscript();

  if (navigator.share) {
    try {
      await navigator.share({ title: "NOVA AI conversation", text });
    } catch (error) {
      if (error.name !== "AbortError") copyText(text);
    }
  } else {
    await copyText(text);
    alert("Conversation copied. You can paste it into a message or document.");
  }
}

function setTheme(theme) {
  const dark = theme === "dark";
  app.classList.toggle("dark", dark);
  document.getElementById("themeIcon").textContent = dark ? "☀" : "☾";
  document.getElementById("themeLabel").textContent = dark ? "Light appearance" : "Dark appearance";
  localStorage.setItem(THEME_KEY, theme);
}

function toggleTheme() {
  setTheme(app.classList.contains("dark") ? "light" : "dark");
}

function openSidebar() {
  app.classList.add("sidebar-open");
}

function closeSidebar() {
  app.classList.remove("sidebar-open");
}

function clearAttachment() {
  attachedText = null;
  attachedFileName = "";
  fileInput.value = "";
  attachmentPreview.hidden = true;
}

function handleFile(file) {
  if (!file) return;

  if (!file.name.toLowerCase().endsWith(".txt") && file.type !== "text/plain") {
    alert("This version supports .txt text files only.");
    return;
  }

  if (file.size > 500000) {
    alert("Please choose a text file smaller than 500 KB.");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    attachedText = String(reader.result || "");
    attachedFileName = file.name;
    attachmentName.textContent = file.name;
    attachmentPreview.hidden = false;
  };

  reader.onerror = () => alert("Could not read that file.");
  reader.readAsText(file);
}

function speakText(text) {
  if (!("speechSynthesis" in window)) {
    alert("Read aloud is not supported in this browser.");
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}

function startVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert("Voice input is not supported in this browser. Try a recent version of Chrome.");
    return;
  }

  if (recognition) {
    recognition.stop();
    recognition = null;
    document.getElementById("voiceButton").classList.remove("listening");
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = true;
  recognition.continuous = false;

  const voiceButton = document.getElementById("voiceButton");
  voiceButton.classList.add("listening");

  recognition.onresult = event => {
    let transcript = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }
    input.value = transcript;
    input.dispatchEvent(new Event("input"));
  };

  recognition.onerror = () => {
    voiceButton.classList.remove("listening");
    recognition = null;
  };

  recognition.onend = () => {
    voiceButton.classList.remove("listening");
    recognition = null;
  };

  recognition.start();
}

/* Event listeners */

composer.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage();
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 150) + "px";
});

input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

document.getElementById("newChat").addEventListener("click", () => {
  if (isGenerating) stopGeneration();
  createChat();
  closeSidebar();
});

document.getElementById("homeButton").addEventListener("click", () => {
  if (isGenerating) stopGeneration();
  if (!getCurrentChat()) createChat();
  else renderChat();
  closeSidebar();
});

document.getElementById("themeToggle").addEventListener("click", toggleTheme);
document.getElementById("openSidebar").addEventListener("click", openSidebar);
document.getElementById("closeSidebar").addEventListener("click", closeSidebar);
document.getElementById("sidebarBackdrop").addEventListener("click", closeSidebar);

document.getElementById("stopButton").addEventListener("click", stopGeneration);
document.getElementById("downloadChat").addEventListener("click", downloadChat);
document.getElementById("shareChat").addEventListener("click", shareChat);

document.getElementById("attachButton").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", event => handleFile(event.target.files[0]));
document.getElementById("removeAttachment").addEventListener("click", clearAttachment);
document.getElementById("voiceButton").addEventListener("click", startVoiceInput);

document.getElementById("searchChats").addEventListener("click", () => {
  const query = prompt("Search your conversations:");
  if (!query) return;

  const matches = chats.filter(chat =>
    chat.title.toLowerCase().includes(query.toLowerCase()) ||
    chat.messages.some(message => message.content.toLowerCase().includes(query.toLowerCase()))
  );

  if (!matches.length) {
    alert("No matching conversations found.");
    return;
  }

  currentChatId = matches[0].id;
  renderChat();
  renderHistory();
  closeSidebar();
});

document.querySelectorAll(".suggestion-card").forEach(card => {
  card.addEventListener("click", () => {
    sendMessage(card.dataset.prompt || "");
  });
});

/* Start NOVA */

setTheme(localStorage.getItem(THEME_KEY) || "light");

if (chats.length) {
  currentChatId = chats[0].id;
} else {
  createChat();
}

renderHistory();
renderChat();