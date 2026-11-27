// =========================================================
// RasoiVoice — Voice-First Kitchen & Tiffin Assistant
// Works 100% without API keys (Browser Web Speech API)
// with optional Wispr Flow API integration hook.
// =========================================================

const EXTRA_ROTI_RATE = 15;
const MEAL_CANCEL_DEDUCTION = 100;
const STATUS_STAGES = ["Pending", "Cooking", "Packed", "Out for Delivery", "Delivered", "Cancelled"];

// Pre-loaded Indian tiffin customers with phonetic aliases for accent handling
let customers = [
  {
    id: 1,
    name: "Sharma ji",
    aliases: ["sharma", "sharmaji", "sarma", "sharma ji"],
    baseRotis: 4,
    extraRotis: 0,
    note: "Regular",
    status: "Cooking",
    cancelled: false,
    monthlyPlan: 3000,
    paid: 2100,
    extrasAmount: 60,
    cancelledDeduction: 0
  },
  {
    id: 2,
    name: "Verma ji",
    aliases: ["verma", "vermaji", "barma", "verma ji", "varma"],
    baseRotis: 4,
    extraRotis: 0,
    note: "Less Oil",
    status: "Cooking",
    cancelled: false,
    monthlyPlan: 3000,
    paid: 1800,
    extrasAmount: 90,
    cancelledDeduction: 0
  },
  {
    id: 3,
    name: "Priya Mehta",
    aliases: ["priya", "mehta", "priya mehta"],
    baseRotis: 3,
    extraRotis: 0,
    note: "No Onion",
    status: "Cooking",
    cancelled: false,
    monthlyPlan: 2800,
    paid: 2000,
    extrasAmount: 45,
    cancelledDeduction: 0
  },
  {
    id: 4,
    name: "Rahul Nair",
    aliases: ["rahul", "nair", "rahul nair"],
    baseRotis: 5,
    extraRotis: 1,
    note: "Extra Dal",
    status: "Cooking",
    cancelled: false,
    monthlyPlan: 3200,
    paid: 2500,
    extrasAmount: 75,
    cancelledDeduction: 0
  },
  {
    id: 5,
    name: "Ananya Das",
    aliases: ["ananya", "das", "ananya das", "anania"],
    baseRotis: 3,
    extraRotis: 0,
    note: "Regular",
    status: "Pending",
    cancelled: false,
    monthlyPlan: 2800,
    paid: 1950,
    extrasAmount: 30,
    cancelledDeduction: 0
  }
];

// Simulated incoming WhatsApp messages for demo
const simulatedWhatsAppQueue = [
  {
    customerId: 2,
    customerName: "Verma ji",
    rawText: "Aaj bina pyaaz aur 2 extra roti bhej dena.",
    spokenPrompt: "Verma ji ka WhatsApp aaya hai: aaj bina pyaaz aur 2 extra roti. Confirm karoon?",
    action: { type: "combo", customerId: 2, extraRotis: 2, note: "No Onion" }
  },
  {
    customerId: 1,
    customerName: "Sharma ji",
    rawText: "Aaj office se jaldi nikal raha hoon, lunch cancel kar do.",
    spokenPrompt: "Sharma ji ka message aaya hai: aaj ka lunch cancel karna hai. Confirm karoon?",
    action: { type: "cancel", customerId: 1 }
  },
  {
    customerId: 5,
    customerName: "Ananya Das",
    rawText: "Please add 3 extra rotis today, friend is visiting.",
    spokenPrompt: "Ananya Das ka message aaya hai: aaj 3 extra roti chahiye. Confirm karoon?",
    action: { type: "extraRoti", customerId: 5, extraRotis: 3 }
  }
];

let waIndex = 0;
let actionHistory = [];
let pendingConfirmation = null;
let isMuted = false;
let isListening = false;
let wisprApiKey = "";
let recognitionLang = "en-IN";
let recognition = null;

// -------------------- INITIALIZATION --------------------

document.addEventListener("DOMContentLoaded", () => {
  setupTabs();
  setupControls();
  setupSpeechRecognition();
  renderAll();
  addLog("bot", "Namaste! RasoiVoice ready hai. Mic dabakar Hindi ya Hinglish mein boliye.");
  // Create New Order modal controls
  document.getElementById("openNewOrderBtn").addEventListener("click", () => {
    document.getElementById("newOrderModal").classList.remove("hidden");
  });

  document.getElementById("closeNewOrderBtn").addEventListener("click", () => {
    document.getElementById("newOrderModal").classList.add("hidden");
  });

  document.getElementById("newOrderForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("newCustName").value.trim();
    const baseRotis = parseInt(document.getElementById("newCustRotis").value, 10) || 4;
    const note = document.getElementById("newCustNote").value;
    const monthlyPlan = parseInt(document.getElementById("newCustPlan").value, 10) || 3000;

    if (!name) return;

    saveUndoSnapshot();

    // Auto-generate voice aliases so voice commands work for the new customer
    const nameParts = name.toLowerCase().split(/\s+/);
    const aliases = [name.toLowerCase(), ...nameParts];

    const newCustomer = {
      id: Date.now(),
      name,
      aliases,
      baseRotis,
      extraRotis: 0,
      note,
      status: "Pending",
      cancelled: false,
      monthlyPlan,
      paid: 0,
      extrasAmount: 0,
      cancelledDeduction: 0
    };

    customers.push(newCustomer);
    renderAll();

    const reply = `Naya order add ho gaya: ${name}, ${baseRotis} roti, ${note}. Ab total ${getTotalRotis()} rotis banani hain.`;
    addLog("bot", "➕ " + reply);
    speak(reply);

    document.getElementById("newOrderForm").reset();
    document.getElementById("newOrderModal").classList.add("hidden");
  });
});

function setupTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });
}

function setupControls() {
  // Mute toggle
  document.getElementById("muteBtn").addEventListener("click", () => {
    isMuted = !isMuted;
    document.getElementById("muteBtn").textContent = isMuted ? "🔇 Muted" : "🔊 Sound On";
    if (isMuted && window.speechSynthesis) window.speechSynthesis.cancel();
  });

  // Settings / API modal
  const openSettings = () => document.getElementById("settingsModal").classList.remove("hidden");
  document.getElementById("settingsBtn").addEventListener("click", openSettings);
  document.getElementById("openApiModalLink").addEventListener("click", openSettings);
  document.getElementById("closeSettingsBtn").addEventListener("click", () => {
    document.getElementById("settingsModal").classList.add("hidden");
  });

  document.getElementById("saveSettingsBtn").addEventListener("click", () => {
    wisprApiKey = document.getElementById("wisprKeyInput").value.trim();
    recognitionLang = document.getElementById("langSelect").value;
    if (recognition) recognition.lang = recognitionLang;

    const banner = document.getElementById("apiBanner");
    const statusText = document.getElementById("apiStatusText");
    if (wisprApiKey) {
      banner.classList.add("connected");
      statusText.innerHTML = "✅ Wispr Flow API: <strong>Key configured</strong> (Ready for cloud cleanup)";
    } else {
      banner.classList.remove("connected");
      statusText.innerHTML = "⚠️ Wispr Flow API: <strong>Key not set</strong> — Running on built-in Browser Voice Engine";
    }
    document.getElementById("settingsModal").classList.add("hidden");
  });

  // Simulate incoming WhatsApp
  document.getElementById("simulateWaBtn").addEventListener("click", simulateIncomingWhatsApp);

  // Undo last action
  document.getElementById("undoBtn").addEventListener("click", undoLastAction);

  // Confirmation bar buttons
  document.getElementById("confirmYesBtn").addEventListener("click", () => resolvePendingConfirmation(true));
  document.getElementById("confirmNoBtn").addEventListener("click", () => resolvePendingConfirmation(false));

  // Quick test chips
  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => handleUserTranscript(chip.dataset.cmd));
  });

  // Text fallback form
  document.getElementById("textCommandForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("textCommandInput");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    handleUserTranscript(text);
  });

  // Simulate kitchen noise test
  document.getElementById("simulateNoiseBtn").addEventListener("click", () => {
    const reply = "Kitchen mein pressure cooker ya mixer ki awaaz tez hai, ek baar phir boliye.";
    addLog("bot", "🔊 [Noise Guard Triggered] " + reply);
    speak(reply);
  });

  // Reminder modal controls
  document.getElementById("closeReminderBtn").addEventListener("click", () => {
    document.getElementById("reminderModal").classList.add("hidden");
  });
  document.getElementById("copyReminderBtn").addEventListener("click", () => {
    const textArea = document.getElementById("reminderText");
    textArea.select();
    navigator.clipboard?.writeText(textArea.value);
    document.getElementById("copyReminderBtn").textContent = "✅ Copied!";
    setTimeout(() => {
      document.getElementById("copyReminderBtn").textContent = "📋 Copy Message";
    }, 1500);
  });
}

// -------------------- VOICE ENGINE --------------------

function setupSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micBtn = document.getElementById("micBtn");
  const micStatus = document.getElementById("micStatus");

  if (!SpeechRecognition) {
    micStatus.textContent = "Browser mic unavailable — use Quick Test Chips or Type below";
    micBtn.addEventListener("click", () => {
      alert("Your browser does not support Web Speech API. Please use Google Chrome or Microsoft Edge, or tap the quick test chips!");
    });
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = recognitionLang;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    isListening = true;
    micBtn.classList.add("listening");
    micStatus.textContent = "Listening... Speak clearly now";
  };

  recognition.onend = () => {
    isListening = false;
    micBtn.classList.remove("listening");
    micStatus.textContent = "Tap Mic & Speak in Hindi / Hinglish / English";
  };

  recognition.onerror = (event) => {
    isListening = false;
    micBtn.classList.remove("listening");
    if (event.error === "no-speech" || event.error === "audio-capture") {
      const msg = "Kitchen mein awaaz thodi tez hai ya mic nahi sun paaya, ek baar phir boliye.";
      addLog("bot", msg);
      speak(msg);
    }
  };

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    const confidence = event.results[0][0].confidence;
    if (confidence > 0 && confidence < 0.35) {
      const msg = "Awaaz saaf nahi aayi. Ek baar phir boliye.";
      addLog("bot", msg);
      speak(msg);
      return;
    }
    handleUserTranscript(transcript);
  };

  micBtn.addEventListener("click", () => {
    if (isListening) {
      recognition.stop();
    } else {
      recognition.start();
    }
  });
}

function speak(text) {
  if (isMuted || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "hi-IN";
  utterance.rate = 1.02;
  window.speechSynthesis.speak(utterance);
}

// Filler-word cleanup (simulating Wispr Flow text refinement locally)
function cleanFillerWords(text) {
  return text
    .replace(/\b(uhh|umm|matlab|woh|actually|basically)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

// -------------------- WHATSAPP SIMULATION --------------------

function simulateIncomingWhatsApp() {
  const msg = simulatedWhatsAppQueue[waIndex % simulatedWhatsAppQueue.length];
  waIndex++;

  addLog("wa", `💬 WhatsApp from ${msg.customerName}: "${msg.rawText}"`);
  setPendingConfirmation(msg.spokenPrompt, msg.action);
  speak(msg.spokenPrompt);
}

function setPendingConfirmation(message, action) {
  pendingConfirmation = action;
  document.getElementById("confirmMessage").textContent = message;
  document.getElementById("confirmBar").classList.remove("hidden");
}

function resolvePendingConfirmation(confirmed) {
  document.getElementById("confirmBar").classList.add("hidden");
  if (!pendingConfirmation) return;

  const action = pendingConfirmation;
  pendingConfirmation = null;

  if (!confirmed) {
    const msg = "Theek hai, change cancel kar diya hai.";
    addLog("bot", msg);
    speak(msg);
    return;
  }

  saveUndoSnapshot();
  const customer = customers.find((c) => c.id === action.customerId);
  if (!customer) return;

  if (action.type === "combo") {
    customer.extraRotis += action.extraRotis;
    customer.extrasAmount += action.extraRotis * EXTRA_ROTI_RATE;
    customer.note = action.note;
    const reply = `Done. ${customer.name} ke ${action.extraRotis} extra roti aur ${action.note} update ho gaya. Ab total ${getTotalRotis()} rotis banani hain.`;
    addLog("bot", reply);
    speak(reply);
  } else if (action.type === "cancel") {
    customer.cancelled = true;
    customer.status = "Cancelled";
    customer.cancelledDeduction += MEAL_CANCEL_DEDUCTION;
    const reply = `Done. ${customer.name} ka aaj ka tiffin cancel ho gaya. Ab total ${getTotalRotis()} rotis banani hain.`;
    addLog("bot", reply);
    speak(reply);
  } else if (action.type === "extraRoti") {
    customer.extraRotis += action.extraRotis;
    customer.extrasAmount += action.extraRotis * EXTRA_ROTI_RATE;
    const reply = `Done. ${customer.name} ke ${action.extraRotis} extra roti add ho gaye (₹${action.extraRotis * EXTRA_ROTI_RATE}). Total rotis ab ${getTotalRotis()} hain.`;
    addLog("bot", reply);
    speak(reply);
  }

  renderAll();
}

// -------------------- CORE COMMAND PARSER --------------------

function handleUserTranscript(rawText) {
  const cleaned = cleanFillerWords(rawText);
  if (cleaned.length < 2) {
    const msg = "Kitchen mein awaaz tez hai, ek baar phir boliye.";
    addLog("bot", msg);
    speak(msg);
    return;
  }

  addLog("chef", `🗣️ Chef: "${cleaned}"`);
  const lower = cleaned.toLowerCase();

  // 1. Check if replying to an active confirmation
  if (pendingConfirmation) {
    if (/(haan|yes|confirm|ok|theek|kar do|done)/i.test(lower)) {
      resolvePendingConfirmation(true);
      return;
    }
    if (/(nahi|no|cancel|mat karo|stop)/i.test(lower)) {
      resolvePendingConfirmation(false);
      return;
    }
  }

  // 2. Undo command
  if (/(undo|wapas|galti)/i.test(lower)) {
    undoLastAction();
    return;
  }

  // 3. Interactive Business AI: Grocery / Ingredient Estimation
  if (/(atta|aata|pyaaz|pyaz|onion|grocery|saman|kitna lagega)/i.test(lower)) {
    const activeCount = customers.filter((c) => !c.cancelled).length;
    const onionCount = customers.filter((c) => !c.cancelled && !c.note.toLowerCase().includes("no onion")).length;
    const attaKg = ((getTotalRotis() * 45) / 1000).toFixed(1);
    const onionKg = ((onionCount * 120) / 1000).toFixed(1);
    const reply = `Abhi ${activeCount} active tiffin aur ${getTotalRotis()} rotis hain. Lagbhag ${attaKg} kilo atta aur ${onionKg} kilo pyaaz lagega.`;
    addLog("bot", reply);
    speak(reply);
    return;
  }

  // 4. Interactive Business AI: Pending Money & Revenue
  if (/(paisa|baaki|pending|dues|bill|kamai|revenue|hisab)/i.test(lower)) {
    const totalPending = getTotalPendingDues();
    const topDebtor = getTopPendingCustomer();
    const reply = `Is mahine total ₹${totalPending} pending hai. Sabse zyada ${topDebtor.name} ka ₹${getCustomerDue(topDebtor)} baaki hai.`;
    addLog("bot", reply);
    speak(reply);
    return;
  }

  // 5. Interactive Business AI: Total Roti Count
  if (/(kitni roti|total roti|kitna roti|count)/i.test(lower)) {
    const activeCount = customers.filter((c) => !c.cancelled).length;
    const reply = `Aaj total ${activeCount} tiffin aur ${getTotalRotis()} rotis banani hain.`;
    addLog("bot", reply);
    speak(reply);
    return;
  }

  // 6. Customer-specific commands (match one or multiple customers)
  const matchedCustomers = findMatchingCustomers(lower);
  if (matchedCustomers.length === 0) {
    const reply = "Customer ka naam samajh nahi aaya. Kripya naam ke saath boliye, jaise 'Verma ji ke 2 extra roti add karo'.";
    addLog("bot", reply);
    speak(reply);
    return;
  }

  // 6a. Cancel order
  if (/(cancel|band|skip|mat bhejo)/i.test(lower)) {
    saveUndoSnapshot();
    matchedCustomers.forEach((c) => {
      c.cancelled = true;
      c.status = "Cancelled";
      c.cancelledDeduction += MEAL_CANCEL_DEDUCTION;
    });
    const names = matchedCustomers.map((c) => c.name).join(" aur ");
    const reply = `Done. ${names} ka aaj ka tiffin cancel kar diya. Ab total ${getTotalRotis()} rotis banani hain.`;
    addLog("bot", reply);
    speak(reply);
    renderAll();
    return;
  }

  // 6b. Extra rotis / chapati / phulka
  if (/(roti|chapati|phulka|extra|add)/i.test(lower)) {
    const qty = extractNumber(lower) || 1;
    const target = matchedCustomers[0];

    // Financial Safety Check for unusually large numbers
    if (qty > 8) {
      const warnMsg = `Kya aapne kaha ${target.name} ke ${qty} extra roti (₹${qty * EXTRA_ROTI_RATE})? Confirm ya Cancel boliye.`;
      setPendingConfirmation(warnMsg, { type: "extraRoti", customerId: target.id, extraRotis: qty });
      addLog("bot", "⚠️ [Safety Check] " + warnMsg);
      speak(warnMsg);
      return;
    }

    saveUndoSnapshot();
    target.extraRotis += qty;
    target.extrasAmount += qty * EXTRA_ROTI_RATE;
    const reply = `Done. ${target.name} ke ${qty} extra roti add ho gaye (₹${qty * EXTRA_ROTI_RATE}). Ab total ${getTotalRotis()} rotis banani hain.`;
    addLog("bot", reply);
    speak(reply);
    renderAll();
    return;
  }

  // 6c. No-onion / Jain customization
  if (/(no onion|bina pyaaz|bina pyaz|jain)/i.test(lower)) {
    saveUndoSnapshot();
    matchedCustomers.forEach((c) => (c.note = "No Onion / Jain"));
    const names = matchedCustomers.map((c) => c.name).join(" aur ");
    const reply = `Updated. ${names} ka tiffin No Onion mark kar diya hai.`;
    addLog("bot", reply);
    speak(reply);
    renderAll();
    return;
  }

  // 6d. Order status update
  const newStatus = detectStatusFromText(lower);
  if (newStatus) {
    saveUndoSnapshot();
    matchedCustomers.forEach((c) => {
      c.cancelled = false;
      c.status = newStatus;
    });
    const names = matchedCustomers.map((c) => c.name).join(" aur ");
    const reply = `Done. ${names} ka order status ${newStatus} mark kar diya hai.`;
    addLog("bot", reply);
    speak(reply);
    renderAll();
    return;
  }

  const fallback = "Command samajh nahi aaya. Aap extra roti, cancel, status update, ya hisab pooch sakte hain.";
  addLog("bot", fallback);
  speak(fallback);
}

// -------------------- HELPERS --------------------

function findMatchingCustomers(lowerText) {
  return customers.filter((c) => c.aliases.some((alias) => lowerText.includes(alias)));
}

function extractNumber(text) {
  const digitMatch = text.match(/\b(\d+)\b/);
  if (digitMatch) return parseInt(digitMatch[1], 10);

  const words = {
    ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3,
    chaar: 4, char: 4, four: 4, paanch: 5, panch: 5, five: 5,
    chhe: 6, six: 6, das: 10, ten: 10, bees: 20, twenty: 20
  };
  for (const [word, val] of Object.entries(words)) {
    if (new RegExp(`\\b${word}\\b`, "i").test(text)) return val;
  }
  return null;
}

function detectStatusFromText(text) {
  if (/(pack|packed|band ho|ready)/i.test(text)) return "Packed";
  if (/(out for delivery|bhej diya|nikal gaya|delivery)/i.test(text)) return "Out for Delivery";
  if (/(delivered|pahunch|mil gaya)/i.test(text)) return "Delivered";
  if (/(cook|cooking|ban raha)/i.test(text)) return "Cooking";
  return null;
}

function saveUndoSnapshot() {
  actionHistory.push(JSON.parse(JSON.stringify(customers)));
  document.getElementById("undoBtn").disabled = false;
}

function undoLastAction() {
  if (actionHistory.length === 0) return;
  customers = actionHistory.pop();
  document.getElementById("undoBtn").disabled = actionHistory.length === 0;
  const reply = "Pichla change wapas kar diya hai (Undo successful).";
  addLog("bot", "↩️ " + reply);
  speak(reply);
  renderAll();
}

function getTotalRotis() {
  return customers.reduce((sum, c) => (c.cancelled ? sum : sum + c.baseRotis + c.extraRotis), 0);
}

function getCustomerBilled(c) {
  return c.monthlyPlan + c.extrasAmount - c.cancelledDeduction;
}

function getCustomerDue(c) {
  return Math.max(0, getCustomerBilled(c) - c.paid);
}

function getTotalPendingDues() {
  return customers.reduce((sum, c) => sum + getCustomerDue(c), 0);
}

function getTopPendingCustomer() {
  return customers.reduce((top, c) => (getCustomerDue(c) > getCustomerDue(top) ? c : top), customers[0]);
}

// -------------------- RENDERING UI --------------------

function renderAll() {
  // Kitchen live counters
  const activeCustomers = customers.filter((c) => !c.cancelled);
  const noOnionCount = activeCustomers.filter((c) => c.note.toLowerCase().includes("no onion")).length;
  const packedCount = activeCustomers.filter((c) => ["Packed", "Out for Delivery", "Delivered"].includes(c.status)).length;

  document.getElementById("statRotis").textContent = getTotalRotis();
  document.getElementById("statTiffins").textContent = activeCustomers.length;
  document.getElementById("statNoOnion").textContent = noOnionCount;
  document.getElementById("statPacked").textContent = packedCount;

  // Orders board
  const ordersList = document.getElementById("ordersList");
  ordersList.innerHTML = "";
  customers.forEach((c) => {
    const row = document.createElement("div");
    row.className = `order-row ${c.cancelled ? "cancelled" : ""}`;
    row.innerHTML = `
      <div>
        <div class="order-name">${c.name}</div>
        <div class="order-meta">Rotis: ${c.baseRotis}${c.extraRotis ? ` (+${c.extraRotis} extra)` : ""} • Note: ${c.note}</div>
      </div>
      <select class="status-select" data-id="${c.id}">
        ${STATUS_STAGES.map((s) => `<option value="${s}" ${c.status === s ? "selected" : ""}>${s}</option>`).join("")}
      </select>
    `;
    row.querySelector("select").addEventListener("change", (e) => {
      saveUndoSnapshot();
      c.status = e.target.value;
      c.cancelled = c.status === "Cancelled";
      renderAll();
    });
    ordersList.appendChild(row);
  });

  // Money & Ledger dashboard
  const todayRev = activeCustomers.reduce((sum, c) => sum + 100 + c.extraRotis * EXTRA_ROTI_RATE, 0);
  const totalBilled = customers.reduce((sum, c) => sum + getCustomerBilled(c), 0);
  const totalPending = getTotalPendingDues();

  document.getElementById("statTodayRev").textContent = `₹${todayRev}`;
  document.getElementById("statMonthlyBilled").textContent = `₹${totalBilled}`;
  document.getElementById("statPendingDues").textContent = `₹${totalPending}`;

  const ledgerList = document.getElementById("ledgerList");
  ledgerList.innerHTML = "";
  customers.forEach((c) => {
    const due = getCustomerDue(c);
    const row = document.createElement("div");
    row.className = "ledger-row";
    row.innerHTML = `
      <div>
        <div class="order-name">${c.name}</div>
        <div class="order-meta">
          Plan: ₹${c.monthlyPlan} | Extras: +₹${c.extrasAmount} | Cancel: -₹${c.cancelledDeduction} | Paid: ₹${c.paid}
        </div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:800; color:${due > 0 ? "#dc2626" : "#15803d"}; margin-bottom:6px;">
          Due: ₹${due}
        </div>
        <button class="btn-small reminder-btn" data-id="${c.id}">💬 WhatsApp Reminder</button>
      </div>
    `;
    row.querySelector(".reminder-btn").addEventListener("click", () => openReminderModal(c));
    ledgerList.appendChild(row);
  });
}

function openReminderModal(customer) {
  const due = getCustomerDue(customer);
  const msg = `Namaste ${customer.name}, aapka is mahine ka tiffin bill ₹${getCustomerBilled(customer)} bana hai (Extras: ₹${customer.extrasAmount}, Paid: ₹${customer.paid}). Pending balance ₹${due} hai. Kripya UPI kar dein. Dhanyavaad!`;
  document.getElementById("reminderText").value = msg;
  document.getElementById("reminderModal").classList.remove("hidden");
}

function addLog(type, text) {
  const logBox = document.getElementById("transcriptLog");
  const entry = document.createElement("div");
  entry.className = `log-entry log-${type}`;
  entry.textContent = text;
  logBox.prepend(entry);
}