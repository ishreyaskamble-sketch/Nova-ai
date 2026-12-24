/* ==========================================
   NOVA AI V19 — THINKING MAP
   Developer: Shreyas Kamble
========================================== */

const API_URL = "https://nova-ai-backend.ishreyaskamble.workers.dev";

const STORAGE = {
  memories: "nova_v19_memories",
  missions: "nova_v19_missions"
};

let conversation = [];
let busy = false;

const $ = id => document.getElementById(id);

function loadData(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

function saveData(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

let memories = loadData(STORAGE.memories);
let missions = loadData(STORAGE.missions);

/* ==========================================
   NAVIGATION
========================================== */

const pages = {
  chat: "chatPage",
  thinking: "thinkingPage",
  mission: "missionPage",
  memory: "memoryPage",
  about: "aboutPage"
};

function showPage(name) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active-page");
  });

  document.querySelectorAll(".nav").forEach(button => {
    button.classList.toggle("active", button.dataset.page === name);
  });

  $(pages[name]).classList.add("active-page");

  const titles = {
    chat: "AI Chat",
    thinking: "Thinking Map",
    mission: "Mission Mode",
    memory: "Project Memory",
    about: "System Status"
  };

  $("pageTitle").textContent = titles[name];
  $("sidebar").classList.remove("open");

  if (name === "thinking") renderThinkingMap();
  if (name === "memory") renderMemories();
  if (name === "mission") renderMissions();
}

document.querySelectorAll(".nav").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

$("menuButton").addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

$("newChat").addEventListener("click", () => {
  conversation = [];
  $("messages").innerHTML = "";
  $("welcome").style.display = "block";
  showPage("chat");
  $("messageInput").focus();
});

$("goMemory").addEventListener("click", () => {
  showPage("memory");
});

/* ==========================================
   SAFE MESSAGE FORMATTING
========================================== */

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function formatMessage(text) {
  let safe = escapeHTML(text);

  // Preserve code blocks before formatting other text.
  const codeBlocks = [];

  safe = safe.replace(/```([\s\S]*?)```/g, (_, code) => {
    codeBlocks.push("<pre><code>" + code + "</code></pre>");
    return `%%CODE${codeBlocks.length - 1}%%`;
  });

  safe = safe.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*(.*?)\*/g, "<em>$1</em>");

  const blocks = safe.split(/\n{2,}/).map(block => {
    if (/^%%CODE\d+%%$/.test(block.trim())) return block;

    if (/^\s*[-*]\s+/m.test(block)) {
      const items = block.split("\n")
        .filter(line => /^\s*[-*]\s+/.test(line))
        .map(line => "<li>" + line.replace(/^\s*[-*]\s+/, "") + "</li>")
        .join("");

      return "<ul>" + items + "</ul>";
    }

    return "<p>" + block.replace(/\n/g, "<br>") + "</p>";
  });

  return blocks.join("").replace(/%%CODE(\d+)%%/g, (_, index) => {
    return codeBlocks[Number(index)];
  });
}

/* ==========================================
   CHAT INTERFACE
========================================== */

function addMessage(role, text) {
  $("welcome").style.display = "none";

  const wrapper = document.createElement("div");
  wrapper.className = "message " + role;

  const icon = document.createElement("div");
  icon.className = "message-icon";
  icon.textContent = role === "user" ? "S" : "✦";

  const content = document.createElement("div");
  content.className = "message-content";
  content.innerHTML = formatMessage(text);

  wrapper.append(icon, content);
  $("messages").appendChild(wrapper);

  window.scrollTo({
    top: document.body.scrollHeight,
    behavior: "smooth"
  });

  return content;
}

function setBusy(value) {
  busy = value;
  $("sendButton").disabled = value;
  $("sendButton").textContent = value ? "…" : "↑";
}

function getMemoryContext() {
  if (!memories.length) return "";

  return memories.slice(-10).map(memory =>
    `- ${memory.title}: ${memory.content}`
  ).join("\n");
}

async function sendMessage() {
  if (busy) return;

  const input = $("messageInput");
  const userText = input.value.trim();

  if (!userText) return;

  input.value = "";
  input.style.height = "36px";

  addMessage("user", userText);

  const memoryContext = getMemoryContext();

  const messageForAI = memoryContext
    ? "Relevant saved project memories (use only when helpful):\n" +
      memoryContext +
      "\n\nUser's actual message:\n" + userText
    : userText;

  conversation.push({
    role: "user",
    content: messageForAI
  });

  conversation = conversation.slice(-30);

  const loading = addMessage("assistant", "NOVA is thinking...");

  setBusy(true);

  try {
    const response = await fetch(API_URL + "/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: conversation
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || "Server error " + response.status);
    }

    const reply = data.reply || data.response ||
      data.result?.response || data.result?.reply;

    if (typeof reply !== "string" || !reply.trim()) {
      throw new Error("The AI returned an empty response.");
    }

    loading.innerHTML = formatMessage(reply);

    conversation.push({
      role: "assistant",
      content: reply
    });

    conversation = conversation.slice(-30);

  } catch (error) {
    loading.textContent =
      "I couldn't get a response from the AI server.\n\nError: " +
      error.message;

    console.error("NOVA connection error:", error);
  } finally {
    setBusy(false);
    input.focus();
  }
}

$("sendButton").addEventListener("click", sendMessage);

$("messageInput").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

$("messageInput").addEventListener("input", event => {
  event.target.style.height = "36px";
  event.target.style.height =
    Math.min(event.target.scrollHeight, 150) + "px";
});

document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => {
    $("messageInput").value = button.dataset.prompt;
    sendMessage();
  });
});

/* ==========================================
   PROJECT MEMORY
========================================== */

function renderMemories() {
  const list = $("memoryList");
  list.innerHTML = "";

  if (!memories.length) {
    list.innerHTML = '<div class="empty-state"><p>No memories saved yet.</p></div>';
  }

  memories.forEach(memory => {
    const card = document.createElement("div");
    card.className = "item-card";

    const title = document.createElement("h4");
    title.textContent = memory.title;

    const content = document.createElement("p");
    content.textContent = memory.content;

    const actions = document.createElement("div");
    actions.className = "item-actions";

    const remove = document.createElement("button");
    remove.textContent = "Delete";

    remove.addEventListener("click", () => {
      memories = memories.filter(item => item.id !== memory.id);
      saveData(STORAGE.memories, memories);
      renderMemories();
      updateStats();
    });

    actions.appendChild(remove);
    card.append(title, content, actions);
    list.appendChild(card);
  });

  updateStats();
}

$("saveMemory").addEventListener("click", () => {
  const title = $("memoryTitle").value.trim();
  const content = $("memoryText").value.trim();

  if (!title || !content) {
    alert("Please enter both a title and memory.");
    return;
  }

  memories.push({
    id: Date.now(),
    title,
    content,
    created: new Date().toISOString()
  });

  saveData(STORAGE.memories, memories);

  $("memoryTitle").value = "";
  $("memoryText").value = "";

  renderMemories();
  alert("Memory saved successfully.");
});

$("clearMemories").addEventListener("click", () => {
  if (!memories.length) return;

  if (!confirm("Delete all saved memories? This cannot be undone.")) return;

  memories = [];
  saveData(STORAGE.memories, memories);

  renderMemories();
  renderThinkingMap();
});

/* ==========================================
   THINKING MAP
========================================== */

function extractTopics(text) {
  const stopWords = new Set([
    "this", "that", "with", "from", "your", "have",
    "what", "when", "where", "which", "about", "there",
    "their", "then", "them", "will", "would", "could",
    "should", "into", "also", "some", "more", "because",
    "project", "memory", "saved"
  ]);

  return [...new Set(
    text.toLowerCase()
      .match(/[a-z0-9]{4,}/g) || []
  )].filter(word => !stopWords.has(word)).slice(0, 8);
}

function renderThinkingMap() {
  const area = $("thinkingContent");

  updateStats();

  if (!memories.length) {
    area.innerHTML = `
      <div class="empty-icon">✧</div>
      <h3>Your Thinking Map is ready</h3>
      <p>Save memories and projects to start building your knowledge map.</p>
      <button class="primary-button" id="goMemoryAgain">Add your first memory</button>
    `;

    $("goMemoryAgain").addEventListener("click", () => showPage("memory"));
    return;
  }

  const topicGroups = {};

  memories.forEach(memory => {
    const topics = extractTopics(memory.title + " " + memory.content);

    topics.forEach(topic => {
      if (!topicGroups[topic]) topicGroups[topic] = [];
      topicGroups[topic].push(memory.title);
    });
  });

  const topics = Object.entries(topicGroups)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 12);

  area.innerHTML = `
    <div class="item-list">
      <div class="item-card">
        <h4>✦ Your saved knowledge</h4>
        <p>${memories.length} saved memories are available in this browser.</p>
      </div>
      ${topics.map(([topic, related]) => `
        <div class="item-card">
          <h4>◇ ${escapeHTML(topic)}</h4>
          <p>Appears in: ${related.map(escapeHTML).join(", ")}</p>
        </div>
      `).join("")}
    </div>
    <p class="muted">Connections are suggested using matching words in your saved memories. They are not verified facts.</p>
  `;
}

/* ==========================================
   MISSION MODE
========================================== */

function renderMissions() {
  const list = $("missionList");
  list.innerHTML = "";

  if (!missions.length) {
    list.innerHTML = '<div class="empty-state"><p>No missions yet. Create your first goal above.</p></div>';
  }

  missions.forEach(mission => {
    const card = document.createElement("div");
    card.className = "item-card";

    const title = document.createElement("h4");
    title.textContent = mission.title;

    const description = document.createElement("p");
    description.textContent = mission.done
      ? "Mission completed"
      : "Mission in progress";

    const actions = document.createElement("div");
    actions.className = "item-actions";

    const toggle = document.createElement("button");
    toggle.textContent = mission.done ? "Reopen" : "Complete";

    toggle.addEventListener("click", () => {
      mission.done = !mission.done;
      saveData(STORAGE.missions, missions);
      renderMissions();
    });

    const remove = document.createElement("button");
    remove.textContent = "Delete";

    remove.addEventListener("click", () => {
      missions = missions.filter(item => item.id !== mission.id);
      saveData(STORAGE.missions, missions);
      renderMissions();
    });

    actions.append(toggle, remove);
    card.append(title, description, actions);
    list.appendChild(card);
  });

  updateStats();
}

$("addMission").addEventListener("click", () => {
  const input = $("missionInput");
  const title = input.value.trim();

  if (!title) {
    alert("Enter a mission name first.");
    return;
  }

  missions.push({
    id: Date.now(),
    title,
    done: false,
    created: new Date().toISOString()
  });

  saveData(STORAGE.missions, missions);
  input.value = "";
  renderMissions();
});

$("missionInput").addEventListener("keydown", event => {
  if (event.key === "Enter") $("addMission").click();
});

/* ==========================================
   DASHBOARD STATS
========================================== */

function updateStats() {
  $("memoryCount").textContent = memories.length;
  $("projectCount").textContent = new Set(
    memories.map(memory => memory.title)
  ).size;
  $("missionCount").textContent = missions.length;
}

/* ==========================================
   BACKEND STATUS
========================================== */

async function testConnection() {
  const status = $("backendStatus");
  const message = $("connectionMessage");

  status.textContent = "Checking...";
  message.textContent = "Connecting to NOVA backend...";

  try {
    const response = await fetch(API_URL, {
      method: "GET"
    });

    const data = await response.json();

    if (!response.ok || data.success === false) {
      throw new Error("Backend returned an error.");
    }

    status.textContent = "Connected";
    status.style.color = "#43e5a0";

    message.textContent =
      "NOVA backend responded successfully. " +
      (data.version ? "Version: " + data.version : "");

  } catch (error) {
    status.textContent = "Connection issue";
    status.style.color = "#ff8c9d";
    message.textContent = error.message;
  }
}

$("testConnection").addEventListener("click", testConnection);
$("refreshMap").addEventListener("click", renderThinkingMap);

/* ==========================================
   INITIALIZE
========================================== */

renderMemories();
renderMissions();
renderThinkingMap();
testConnection();

console.log("NOVA AI V19 frontend initialized.");
