/* =========================================
   NOVA AI V19
   Developer: Shreyas Kamble
========================================= */

const API_URL = "https://nova-ai-backend.ishreyaskamble.workers.dev";

const $ = id => document.getElementById(id);

const STORAGE = {
  memories: "nova_v19_memories",
  missions: "nova_v19_missions"
};

let memories = load(STORAGE.memories);
let missions = load(STORAGE.missions);
let conversation = [];
let busy = false;

function load(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function save(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  })[char]);
}

/* BASIC MESSAGE FORMATTING */

function formatMessage(value) {
  let text = escapeHTML(value);
  const blocks = [];

  text = text.replace(/```([\s\S]*?)```/g, (_, code) => {
    blocks.push("<pre><code>" + code + "</code></pre>");
    return `%%BLOCK${blocks.length - 1}%%`;
  });

  text = text.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  text = text.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*(.*?)\*/g, "<em>$1</em>");

  text = text.split(/\n{2,}/).map(part => {
    if (/^%%BLOCK\d+%%$/.test(part.trim())) return part;

    if (/^\s*[-*]\s+/m.test(part)) {
      return "<ul>" + part.split("\n")
        .filter(line => /^\s*[-*]\s+/.test(line))
        .map(line => "<li>" + line.replace(/^\s*[-*]\s+/, "") + "</li>")
        .join("") + "</ul>";
    }

    return "<p>" + part.replace(/\n/g, "<br>") + "</p>";
  }).join("");

  return text.replace(/%%BLOCK(\d+)%%/g, (_, index) => blocks[Number(index)]);
}

/* NAVIGATION */

const pageIds = {
  chat:"chatPage",
  thinking:"thinkingPage",
  mission:"missionPage",
  memory:"memoryPage",
  about:"aboutPage"
};

const pageTitles = {
  chat:"AI Chat",
  thinking:"Thinking Map",
  mission:"Mission Mode",
  memory:"Project Memory",
  about:"System Status"
};

function showPage(name) {
  Object.values(pageIds).forEach(id => {
    $(id).classList.remove("active-page");
  });

  $(pageIds[name]).classList.add("active-page");

  document.querySelectorAll(".nav").forEach(button => {
    button.classList.toggle("active", button.dataset.page === name);
  });

  $("pageTitle").textContent = pageTitles[name];
  $("sidebar").classList.remove("open");

  if (name === "memory") renderMemories();
  if (name === "mission") renderMissions();
  if (name === "thinking") renderThinkingMap();
}

document.querySelectorAll(".nav").forEach(button => {
  button.addEventListener("click", () => showPage(button.dataset.page));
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

/* CHAT */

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
    top:document.body.scrollHeight,
    behavior:"smooth"
  });

  return content;
}

function setBusy(value) {
  busy = value;
  $("sendButton").disabled = value;
  $("sendButton").textContent = value ? "…" : "↑";
}

function memoryContext() {
  return memories.slice(-10).map(item =>
    "- " + item.title + ": " + item.content
  ).join("\n");
}

async function sendMessage() {
  if (busy) return;

  const input = $("messageInput");
  const userText = input.value.trim();

  if (!userText) return;

  input.value = "";
  input.style.height = "40px";

  addMessage("user", userText);

  const context = memoryContext();

  const actualMessage = context
    ? "Optional saved project context:\n" + context +
      "\n\nUser message:\n" + userText
    : userText;

  conversation.push({
    role:"user",
    content:actualMessage
  });

  conversation = conversation.slice(-30);

  const output = addMessage("assistant", "NOVA is thinking...");
  setBusy(true);

  try {
    const response = await fetch(API_URL + "/chat", {
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({messages:conversation})
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || "HTTP " + response.status);
    }

    const reply =
      data.reply ||
      data.response ||
      data.result?.response ||
      data.result?.reply;

    if (typeof reply !== "string" || !reply.trim()) {
      throw new Error("The AI returned an empty response.");
    }

    output.innerHTML = formatMessage(reply);

    conversation.push({
      role:"assistant",
      content:reply
    });

    conversation = conversation.slice(-30);

  } catch (error) {
    output.textContent =
      "NOVA could not connect to the AI server.\n\n" + error.message;

    console.error("NOVA error:", error);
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
  event.target.style.height = "40px";
  event.target.style.height =
    Math.min(event.target.scrollHeight, 150) + "px";
});

document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => {
    $("messageInput").value = button.dataset.prompt;
    sendMessage();
  });
});

/* MEMORY */

function renderMemories() {
  const list = $("memoryList");
  list.innerHTML = "";

  if (!memories.length) {
    list.innerHTML = '<div class="empty-state">No saved memories yet.</div>';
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
      save(STORAGE.memories, memories);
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
    alert("Enter a title and memory first.");
    return;
  }

  memories.push({
    id:Date.now(),
    title,
    content
  });

  save(STORAGE.memories, memories);

  $("memoryTitle").value = "";
  $("memoryText").value = "";

  renderMemories();
  alert("Memory saved.");
});

$("clearMemories").addEventListener("click", () => {
  if (!memories.length) return;

  if (!confirm("Delete all saved memories?")) return;

  memories = [];
  save(STORAGE.memories, memories);

  renderMemories();
  renderThinkingMap();
});

/* THINKING MAP */

function getTopics(text) {
  const ignored = new Set([
    "this","that","with","from","your","have","what",
    "when","where","which","about","there","their",
    "then","them","will","would","could","should",
    "into","also","some","more","because"
  ]);

  return [...new Set(
    text.toLowerCase().match(/[a-z0-9]{4,}/g) || []
  )].filter(word => !ignored.has(word));
}

function renderThinkingMap() {
  const area = $("thinkingContent");
  updateStats();

  if (!memories.length) {
    area.innerHTML = `
      <div style="font-size:35px">✧</div>
      <h3>Your Thinking Map is ready</h3>
      <p>Save a memory to begin connecting related ideas.</p>
      <button class="primary-button" id="firstMemory">Add memory</button>
    `;

    $("firstMemory").addEventListener("click", () => showPage("memory"));
    return;
  }

  const groups = {};

  memories.forEach(memory => {
    getTopics(memory.title + " " + memory.content).forEach(topic => {
      if (!groups[topic]) groups[topic] = [];
      groups[topic].push(memory.title);
    });
  });

  const sorted = Object.entries(groups)
    .sort((a,b) => b[1].length - a[1].length)
    .slice(0,20);

  area.innerHTML = `
    <div class="item-list">
      <div class="item-card">
        <h4>✦ Knowledge overview</h4>
        <p>${memories.length} saved memories found.</p>
      </div>
      ${sorted.map(([topic, related]) => `
        <div class="item-card">
          <h4>◇ ${escapeHTML(topic)}</h4>
          <p>Related memories: ${related.map(escapeHTML).join(", ")}</p>
        </div>
      `).join("")}
    </div>
    <p class="muted">These are suggested keyword connections, not verified knowledge relationships.</p>
  `;
}

/* MISSIONS */

function renderMissions() {
  const list = $("missionList");
  list.innerHTML = "";

  if (!missions.length) {
    list.innerHTML = '<div class="empty-state">No missions created yet.</div>';
  }

  missions.forEach(mission => {
    const card = document.createElement("div");
    card.className = "item-card";

    const title = document.createElement("h4");
    title.textContent = mission.title;

    const description = document.createElement("p");
    description.textContent = mission.done
      ? "✓ Completed"
      : "◷ In progress";

    const actions = document.createElement("div");
    actions.className = "item-actions";

    const toggle = document.createElement("button");
    toggle.textContent = mission.done ? "Reopen" : "Complete";

    toggle.addEventListener("click", () => {
      mission.done = !mission.done;
      save(STORAGE.missions, missions);
      renderMissions();
    });

    const remove = document.createElement("button");
    remove.textContent = "Delete";

    remove.addEventListener("click", () => {
      missions = missions.filter(item => item.id !== mission.id);
      save(STORAGE.missions, missions);
      renderMissions();
    });

    actions.append(toggle, remove);
    card.append(title, description, actions);
    list.appendChild(card);
  });

  updateStats();
}

$("addMission").addEventListener("click", () => {
  const title = $("missionInput").value.trim();

  if (!title) {
    alert("Enter a mission name.");
    return;
  }

  missions.push({
    id:Date.now(),
    title,
    done:false
  });

  save(STORAGE.missions, missions);
  $("missionInput").value = "";
  renderMissions();
});

$("missionInput").addEventListener("keydown", event => {
  if (event.key === "Enter") $("addMission").click();
});

/* STATS */

function updateStats() {
  $("memoryCount").textContent = memories.length;
  $("projectCount").textContent =
    new Set(memories.map(item => item.title)).size;
  $("missionCount").textContent = missions.length;
}

/* BACKEND CONNECTION */

async function testConnection() {
  $("backendStatus").textContent = "Checking...";
  $("connectionMessage").textContent = "Testing NOVA backend...";

  try {
    const response = await fetch(API_URL);
    const data = await response.json();

    if (!response.ok || data.success === false) {
      throw new Error("Backend returned an error.");
    }

    $("backendStatus").textContent = "Connected";
    $("backendStatus").style.color = "#43e5a0";

    $("connectionMessage").textContent =
      "Backend responded successfully. " +
      (data.version || "");

  } catch (error) {
    $("backendStatus").textContent = "Connection issue";
    $("backendStatus").style.color = "#ff8c9d";
    $("connectionMessage").textContent = error.message;
  }
}

$("testConnection").addEventListener("click", testConnection);
$("refreshMap").addEventListener("click", renderThinkingMap);

/* START */

renderMemories();
renderMissions();
renderThinkingMap();
testConnection();

console.log("NOVA AI V19 ready.");
