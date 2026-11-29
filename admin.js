import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getDatabase,
  ref,
  set,
  update,
  remove,
  onValue,
  off
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

// ==================== CONFIGURAÇÃO FIREBASE ====================
const firebaseConfig = {
  apiKey: "AIzaSyBSEsThVQHmJGx-RHEK7kZbmoPYNVdWMfc",
  authDomain: "swipe-lab-gg.firebaseapp.com",
  databaseURL: "https://swipe-lab-gg-default-rtdb.firebaseio.com",
  projectId: "swipe-lab-gg",
  storageBucket: "swipe-lab-gg.firebasestorage.app",
  messagingSenderId: "712110168140",
  appId: "1:712110168140:web:4a3294cbd7594aa309bce9"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const googleProvider = new GoogleAuthProvider();

// ==================== CREDENCIAIS ADMIN ====================
const ADMIN_EMAIL = "eubrandooficial@gmail.com";
const ADMIN_ACCESS_PASSWORD = "swipelab2026";
const SESSION_KEY = "swipelab_admin_unlocked";

const PLAN_LABELS = {
  free: "Gratuito",
  flow: "FLOW",
  prime: "PRIME"
};

const PLAN_LIMITS = {
  free: 2,
  flow: 10,
  prime: 20
};

const SUBJECT_LABELS = {
  pagamento: "Pagamento / Aprovação PIX",
  gerador: "Dúvida no gerador",
  bug: "Relatar um problema",
  outro: "Outro assunto"
};

// ==================== HELPERS ====================
const $ = (id) => document.getElementById(id);

function toast(msg, isError = false) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "toast show" + (isError ? " error" : "");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove("show"), 3200);
}

function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str == null ? "" : String(str);
  return d.innerHTML;
}

function formatBRL(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function formatDate(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

// ==================== ESTADO DO PAINEL ====================
let currentAdminUser = null;
let allUsers = [];
let allPayments = [];
let allCoupons = [];
let allTickets = [];

let currentAdminView = "overview";
let currentPaymentFilter = "pending";
let currentSupportFilter = "open";
let selectedProofPayment = null;

let listenersAttached = false;
const activeRefs = [];

// ==================== AUTENTICAÇÃO ADMIN (GOOGLE + SENHA) ====================
function showGoogleStep() {
  $("adminAuthScreen").style.display = "flex";
  $("adminAppScreen").style.display = "none";
  $("adminGoogleStep").style.display = "block";
  $("adminLoginForm").style.display = "none";
}

function showPasswordStep(email) {
  $("adminAuthScreen").style.display = "flex";
  $("adminAppScreen").style.display = "none";
  $("adminGoogleStep").style.display = "none";
  $("adminLoginForm").style.display = "flex";
  $("adminVerifiedEmail").textContent = email;
}

function unlockAdminPanel() {
  if (!currentAdminUser || (currentAdminUser.email || "").toLowerCase() !== ADMIN_EMAIL) {
    showGoogleStep();
    return;
  }
  sessionStorage.setItem(SESSION_KEY, "1");
  $("adminAuthScreen").style.display = "none";
  $("adminAppScreen").style.display = "flex";
  attachRealtimeListeners();
  showAdminView("overview");
}

async function lockAdminPanel() {
  sessionStorage.removeItem(SESSION_KEY);
  detachRealtimeListeners();
  $("adminPasswordInput").value = "";
  $("adminAuthMsg").textContent = "";
  await signOut(auth);
  showGoogleStep();
}

$("btnAdminGoogleAuth").addEventListener("click", async () => {
  const btn = $("btnAdminGoogleAuth");
  const msg = $("adminAuthMsg");
  btn.disabled = true;
  msg.textContent = "Verificando conta Google...";
  msg.className = "auth-msg";

  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    console.error("Erro login admin Google:", err);
    msg.textContent = "Falha ao entrar com Google. Verifique se pop-ups estão permitidos.";
    msg.className = "auth-msg error";
  } finally {
    btn.disabled = false;
  }
});

$("btnAdminSwitchGoogle").addEventListener("click", async () => {
  sessionStorage.removeItem(SESSION_KEY);
  await signOut(auth);
  $("adminAuthMsg").textContent = "";
});

onAuthStateChanged(auth, async (user) => {
  const msg = $("adminAuthMsg");

  if (!user) {
    currentAdminUser = null;
    detachRealtimeListeners();
    showGoogleStep();
    return;
  }

  const email = (user.email || "").toLowerCase();
  if (email !== ADMIN_EMAIL) {
    await signOut(auth);
    currentAdminUser = null;
    sessionStorage.removeItem(SESSION_KEY);
    showGoogleStep();
    msg.textContent = `Acesso negado: "${email}" não é a conta administradora.`;
    msg.className = "auth-msg error";
    return;
  }

  currentAdminUser = user;
  msg.textContent = "";

  if (sessionStorage.getItem(SESSION_KEY) === "1") {
    unlockAdminPanel();
  } else {
    showPasswordStep(email);
  }
});

$("btnTogglePass").addEventListener("click", () => {
  const inp = $("adminPasswordInput");
  inp.type = inp.type === "password" ? "text" : "password";
});

$("adminLoginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const typed = $("adminPasswordInput").value;
  const msg = $("adminAuthMsg");

  if (!currentAdminUser) {
    showGoogleStep();
    return;
  }

  if (typed === ADMIN_ACCESS_PASSWORD) {
    msg.textContent = "";
    unlockAdminPanel();
    toast("Painel administrativo desbloqueado.");
  } else {
    msg.textContent = "Senha incorreta. Tente novamente.";
    msg.className = "auth-msg error";
  }
});

$("btnAdminLogout").addEventListener("click", async () => {
  await lockAdminPanel();
  toast("Painel bloqueado.");
});

// ==================== NAVEGAÇÃO ====================
function showAdminView(view) {
  currentAdminView = view;
  const viewsMap = {
    overview: "viewAdminOverview",
    payments: "viewAdminPayments",
    users: "viewAdminUsers",
    coupons: "viewAdminCoupons",
    support: "viewAdminSupport"
  };

  Object.entries(viewsMap).forEach(([key, id]) => {
    const el = $(id);
    if (el) el.style.display = key === view ? "block" : "none";
  });

  document.querySelectorAll("[data-admin-view]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-admin-view") === view);
  });

  renderAll();
}

document.querySelectorAll("[data-admin-view]").forEach((btn) => {
  btn.addEventListener("click", () => showAdminView(btn.getAttribute("data-admin-view")));
});

$("adminBrandHome").addEventListener("click", () => showAdminView("overview"));
$("btnGoToPayments").addEventListener("click", () => showAdminView("payments"));
$("btnGoToUsers").addEventListener("click", () => showAdminView("users"));
$("btnRefreshOverview").addEventListener("click", () => {
  renderAll();
  toast("Dados sincronizados em tempo real.");
});

// ==================== LISTENERS FIREBASE RTDB ====================
function attachRealtimeListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  const usersRef = ref(db, "users");
  const paymentsRef = ref(db, "payments");
  const couponsRef = ref(db, "coupons");
  const ticketsRef = ref(db, "supportTickets");

  activeRefs.push(usersRef, paymentsRef, couponsRef, ticketsRef);

  onValue(usersRef, (snap) => {
    const raw = snap.val() || {};
    allUsers = Object.values(raw).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderAll();
  });

  onValue(paymentsRef, (snap) => {
    const raw = snap.val() || {};
    allPayments = Object.values(raw).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderAll();
  });

  onValue(couponsRef, (snap) => {
    const raw = snap.val() || {};
    allCoupons = Object.values(raw).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderCoupons();
  });

  onValue(ticketsRef, (snap) => {
    const raw = snap.val() || {};
    allTickets = Object.values(raw).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderSupportTickets();
    updateNavBadges();
  });
}

function detachRealtimeListeners() {
  activeRefs.forEach((r) => off(r));
  activeRefs.length = 0;
  listenersAttached = false;
}

function updateNavBadges() {
  const pendingCount = allPayments.filter((p) => p.status === "pending").length;
  const openTickets = allTickets.filter((t) => (t.status || "open") === "open").length;

  const pBadge = $("pendingPaymentsCount");
  if (pBadge) {
    pBadge.textContent = pendingCount;
    pBadge.style.display = pendingCount > 0 ? "inline-block" : "none";
  }

  const tBadge = $("openTicketsCount");
  if (tBadge) {
    tBadge.textContent = openTickets;
    tBadge.style.display = openTickets > 0 ? "inline-block" : "none";
  }
}

function renderAll() {
  updateNavBadges();
  renderOverview();
  renderPayments();
  renderUsers();
  renderCoupons();
  renderSupportTickets();
}

// ==================== 1. VISÃO GERAL ====================
function renderOverview() {
  const totalUsers = allUsers.length;
  const activePaid = allUsers.filter(
    (u) => !u.banned && (u.plan === "flow" || u.plan === "prime")
  ).length;
  const pendingPayments = allPayments.filter((p) => p.status === "pending");
  const totalRevenue = allPayments
    .filter((p) => p.status === "approved")
    .reduce((acc, p) => acc + Number(p.finalPrice || 0), 0);

  $("statTotalUsers").textContent = totalUsers;
  $("statActivePaid").textContent = activePaid;
  $("statPendingPayments").textContent = pendingPayments.length;
  $("statTotalRevenue").textContent = formatBRL(totalRevenue);

  const pendingContainer = $("overviewPendingList");
  if (!pendingPayments.length) {
    pendingContainer.innerHTML = `<div class="empty-box">Nenhum pagamento aguardando análise no momento.</div>`;
  } else {
    pendingContainer.innerHTML = pendingPayments
      .slice(0, 5)
      .map(
        (p) => `
      <div class="compact-item">
        <div class="compact-item-main">
          <strong>${escapeHtml(p.userName || p.userEmail || "Usuário")} · ${escapeHtml(PLAN_LABELS[p.plan] || p.plan)}</strong>
          <div class="compact-item-meta">${formatBRL(p.finalPrice)} · ${formatDate(p.createdAt)}</div>
        </div>
        <button class="btn-mini-action" data-quick-proof="${escapeHtml(p.id)}" type="button">Analisar</button>
      </div>`
      )
      .join("");

    pendingContainer.querySelectorAll("[data-quick-proof]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = allPayments.find((item) => item.id === btn.getAttribute("data-quick-proof"));
        if (p) openProofModal(p);
      });
    });
  }

  const recentUsersContainer = $("overviewRecentUsers");
  if (!allUsers.length) {
    recentUsersContainer.innerHTML = `<div class="empty-box">Nenhum usuário cadastrado ainda.</div>`;
  } else {
    recentUsersContainer.innerHTML = allUsers
      .slice(0, 5)
      .map(
        (u) => `
      <div class="compact-item">
        <div class="compact-item-main">
          <strong>${escapeHtml(u.displayName || "Criador")}</strong>
          <div class="compact-item-meta">${escapeHtml(u.email || "")}</div>
        </div>
        <span class="plan-tag ${escapeHtml(u.plan || "free")}">${escapeHtml(PLAN_LABELS[u.plan || "free"])}</span>
      </div>`
      )
      .join("");
  }
}

// ==================== 2. PAGAMENTOS PIX ====================
document.querySelectorAll("[data-payment-filter]").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentPaymentFilter = btn.getAttribute("data-payment-filter");
    document.querySelectorAll("[data-payment-filter]").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    renderPayments();
  });
});

function renderPayments() {
  const container = $("paymentsListContainer");
  if (!container) return;

  const filtered =
    currentPaymentFilter === "all"
      ? allPayments
      : allPayments.filter((p) => p.status === currentPaymentFilter);

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-box" style="grid-column:1/-1">Nenhum pagamento encontrado para este filtro.</div>`;
    return;
  }

  const statusText = {
    pending: "Pendente",
    approved: "Aprovado",
    rejected: "Recusado"
  };

  container.innerHTML = filtered
    .map((p) => {
      const planName = PLAN_LABELS[p.plan] || p.plan;
      const isPending = p.status === "pending";
      return `
      <div class="payment-card">
        <div class="payment-card-head">
          <div class="payment-user">
            <strong>${escapeHtml(p.userName || "Criador")}</strong>
            <span>${escapeHtml(p.userEmail || "")}</span>
          </div>
          <span class="status-badge ${escapeHtml(p.status)}">${statusText[p.status] || p.status}</span>
        </div>

        <div class="payment-details">
          <div>
            <span>Plano solicitado</span>
            <strong>${escapeHtml(planName)}</strong>
          </div>
          <div>
            <span>Valor final</span>
            <strong>${formatBRL(p.finalPrice)}</strong>
          </div>
          <div>
            <span>Cupom</span>
            <strong>${p.couponCode ? `${escapeHtml(p.couponCode)} (-${p.discountPercent || 0}%)` : "Sem cupom"}</strong>
          </div>
          <div>
            <span>Enviado em</span>
            <strong>${formatDate(p.createdAt)}</strong>
          </div>
        </div>

        ${
          p.proofBase64
            ? `
          <div class="payment-thumb-preview" data-open-proof="${escapeHtml(p.id)}">
            <img src="${p.proofBase64}" alt="Comprovante PIX">
            <span class="payment-thumb-overlay-label">Ampliar comprovante</span>
          </div>`
            : ""
        }

        <div class="payment-actions">
          <button class="btn-view-proof" data-open-proof="${escapeHtml(p.id)}" type="button">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
            Ver comprovante
          </button>
          ${
            isPending
              ? `
            <button class="btn-reject" data-reject-pay="${escapeHtml(p.id)}" type="button">Recusar</button>
            <button class="btn-approve" data-approve-pay="${escapeHtml(p.id)}" type="button">Aprovar e liberar</button>`
              : ""
          }
        </div>
      </div>`;
    })
    .join("");

  container.querySelectorAll("[data-open-proof]").forEach((el) => {
    el.addEventListener("click", () => {
      const p = allPayments.find((item) => item.id === el.getAttribute("data-open-proof"));
      if (p) openProofModal(p);
    });
  });

  container.querySelectorAll("[data-approve-pay]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = allPayments.find((item) => item.id === btn.getAttribute("data-approve-pay"));
      if (p) approvePayment(p);
    });
  });

  container.querySelectorAll("[data-reject-pay]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = allPayments.find((item) => item.id === btn.getAttribute("data-reject-pay"));
      if (p) rejectPayment(p);
    });
  });
}

function openProofModal(payment) {
  selectedProofPayment = payment;
  const planName = PLAN_LABELS[payment.plan] || payment.plan;
  $("proofModalTitle").textContent = `${payment.userName || "Usuário"} — Plano ${planName}`;
  $("proofModalMeta").innerHTML = `
    <strong>E-mail:</strong> ${escapeHtml(payment.userEmail || "")}<br>
    <strong>Valor:</strong> ${formatBRL(payment.finalPrice)} ${payment.couponCode ? `(Cupom: ${escapeHtml(payment.couponCode)})` : ""}<br>
    <strong>Enviado em:</strong> ${formatDate(payment.createdAt)}
  `;
  $("proofModalImg").src = payment.proofBase64 || "";
  $("proofModalActions").style.display = payment.status === "pending" ? "flex" : "none";
  $("modalProofViewer").style.display = "flex";
}

function closeProofModal() {
  $("modalProofViewer").style.display = "none";
  selectedProofPayment = null;
}

async function approvePayment(payment) {
  if (!confirm(`Aprovar o pagamento de ${payment.userEmail} e liberar o plano ${PLAN_LABELS[payment.plan]}?`)) {
    return;
  }
  try {
    await update(ref(db, `payments/${payment.id}`), {
      status: "approved",
      reviewedAt: Date.now()
    });
    await update(ref(db, `users/${payment.uid}`), {
      plan: payment.plan,
      pendingPaymentId: null,
      usageMonth: getCurrentMonthKey(),
      generationsUsed: 0
    });
    closeProofModal();
    toast(`Plano ${PLAN_LABELS[payment.plan]} liberado com sucesso!`);
  } catch (err) {
    console.error("Erro ao aprovar pagamento:", err);
    toast("Erro ao aprovar pagamento.", true);
  }
}

async function rejectPayment(payment) {
  if (!confirm(`Recusar o comprovante enviado por ${payment.userEmail}?`)) {
    return;
  }
  try {
    await update(ref(db, `payments/${payment.id}`), {
      status: "rejected",
      reviewedAt: Date.now()
    });
    await update(ref(db, `users/${payment.uid}`), {
      pendingPaymentId: null
    });
    closeProofModal();
    toast("Pagamento recusado.");
  } catch (err) {
    console.error("Erro ao recusar pagamento:", err);
    toast("Erro ao recusar pagamento.", true);
  }
}

$("btnCloseProofModal").addEventListener("click", closeProofModal);
$("modalProofViewer").addEventListener("click", (e) => {
  if (e.target === $("modalProofViewer")) closeProofModal();
});
$("btnProofApprove").addEventListener("click", () => {
  if (selectedProofPayment) approvePayment(selectedProofPayment);
});
$("btnProofReject").addEventListener("click", () => {
  if (selectedProofPayment) rejectPayment(selectedProofPayment);
});

// ==================== 3. USUÁRIOS & BANIMENTO ====================
$("userSearchInput").addEventListener("input", renderUsers);
$("userPlanFilter").addEventListener("change", renderUsers);
$("userStatusFilter").addEventListener("change", renderUsers);

function renderUsers() {
  const container = $("usersListContainer");
  if (!container) return;

  const query = ($("userSearchInput").value || "").trim().toLowerCase();
  const planFilter = $("userPlanFilter").value;
  const statusFilter = $("userStatusFilter").value;

  const filtered = allUsers.filter((u) => {
    const matchText =
      !query ||
      (u.displayName || "").toLowerCase().includes(query) ||
      (u.email || "").toLowerCase().includes(query) ||
      (u.uid || "").toLowerCase().includes(query);

    const userPlan = u.plan || "free";
    const matchPlan = planFilter === "all" || userPlan === planFilter;
    const isBanned = Boolean(u.banned);
    const matchStatus =
      statusFilter === "all" ||
      (statusFilter === "banned" && isBanned) ||
      (statusFilter === "active" && !isBanned);

    return matchText && matchPlan && matchStatus;
  });

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-box">Nenhum usuário encontrado com esses filtros.</div>`;
    return;
  }

  const monthKey = getCurrentMonthKey();

  container.innerHTML = filtered
    .map((u) => {
      const plan = u.plan || "free";
      const limit = PLAN_LIMITS[plan] || 2;
      const used = u.usageMonth === monthKey ? Number(u.generationsUsed || 0) : 0;
      const isBanned = Boolean(u.banned);
      const initial = (u.displayName || u.email || "U").charAt(0).toUpperCase();

      return `
      <div class="user-row-card ${isBanned ? "is-banned" : ""}">
        <div class="user-row-info">
          ${
            u.photoURL
              ? `<img class="user-avatar" src="${escapeHtml(u.photoURL)}" alt="">`
              : `<div class="user-avatar">${escapeHtml(initial)}</div>`
          }
          <div class="user-row-meta">
            <strong>
              ${escapeHtml(u.displayName || "Criador")}
              <span class="plan-tag ${escapeHtml(plan)}">${escapeHtml(PLAN_LABELS[plan] || plan)}</span>
              <span class="status-badge ${isBanned ? "banned" : "active"}">${isBanned ? "Banido" : "Ativo"}</span>
            </strong>
            <span>${escapeHtml(u.email || "")}</span>
            <small>Uso mensal: ${used}/${limit} · UID: ${escapeHtml(u.uid || "")}</small>
          </div>
        </div>

        <div class="user-row-controls">
          <select data-user-plan="${escapeHtml(u.uid)}" aria-label="Alterar plano">
            <option value="free" ${plan === "free" ? "selected" : ""}>Gratuito</option>
            <option value="flow" ${plan === "flow" ? "selected" : ""}>FLOW</option>
            <option value="prime" ${plan === "prime" ? "selected" : ""}>PRIME</option>
          </select>
          <button class="btn-reset-usage" data-reset-user="${escapeHtml(u.uid)}" type="button">Zerar uso</button>
          <button class="${isBanned ? "btn-unban" : "btn-ban"}" data-toggle-ban="${escapeHtml(u.uid)}" data-is-banned="${isBanned}" type="button">
            ${isBanned ? "Desbanir" : "Banir"}
          </button>
        </div>
      </div>`;
    })
    .join("");

  container.querySelectorAll("[data-user-plan]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const uid = sel.getAttribute("data-user-plan");
      const newPlan = sel.value;
      try {
        await update(ref(db, `users/${uid}`), { plan: newPlan });
        toast(`Plano atualizado para ${PLAN_LABELS[newPlan]}.`);
      } catch {
        toast("Erro ao alterar plano.", true);
      }
    });
  });

  container.querySelectorAll("[data-reset-user]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const uid = btn.getAttribute("data-reset-user");
      try {
        await update(ref(db, `users/${uid}`), {
          usageMonth: getCurrentMonthKey(),
          generationsUsed: 0
        });
        toast("Contador de gerações zerado.");
      } catch {
        toast("Erro ao zerar contador.", true);
      }
    });
  });

  container.querySelectorAll("[data-toggle-ban]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const uid = btn.getAttribute("data-toggle-ban");
      const currentlyBanned = btn.getAttribute("data-is-banned") === "true";
      const actionLabel = currentlyBanned ? "desbanir" : "banir";
      if (!confirm(`Tem certeza que deseja ${actionLabel} este usuário?`)) return;

      try {
        await update(ref(db, `users/${uid}`), { banned: !currentlyBanned });
        toast(currentlyBanned ? "Usuário desbanido." : "Usuário banido do sistema.");
      } catch {
        toast("Erro ao atualizar status do usuário.", true);
      }
    });
  });
}

// ==================== 4. CUPONS DE DESCONTO ====================
$("couponCreateForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("couponCodeInput").value.trim().toUpperCase().replace(/\s+/g, "");
  const discountPercent = Math.max(1, Math.min(90, parseInt($("couponDiscountInput").value, 10) || 10));

  if (!code) {
    toast("Digite um código válido para o cupom.", true);
    return;
  }

  try {
    await set(ref(db, `coupons/${code}`), {
      code,
      discountPercent,
      active: true,
      createdAt: Date.now()
    });
    $("couponCodeInput").value = "";
    toast(`Cupom ${code} (${discountPercent}%) criado.`);
  } catch {
    toast("Erro ao salvar cupom.", true);
  }
});

function renderCoupons() {
  const container = $("couponsListContainer");
  if (!container) return;

  if (!allCoupons.length) {
    container.innerHTML = `<div class="empty-box">Nenhum cupom customizado cadastrado ainda.</div>`;
    return;
  }

  container.innerHTML = allCoupons
    .map((c) => {
      const isActive = c.active !== false;
      return `
      <div class="coupon-item">
        <div>
          <div class="coupon-code">${escapeHtml(c.code)} · ${c.discountPercent}% OFF</div>
          <div class="compact-item-meta">${isActive ? "Ativo no checkout" : "Desativado"}</div>
        </div>
        <div class="coupon-actions">
          <button class="btn-mini-action" data-toggle-coupon="${escapeHtml(c.code)}" data-active="${isActive}" type="button">
            ${isActive ? "Pausar" : "Ativar"}
          </button>
          <button class="btn-mini-danger" data-delete-coupon="${escapeHtml(c.code)}" type="button">Excluir</button>
        </div>
      </div>`;
    })
    .join("");

  container.querySelectorAll("[data-toggle-coupon]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const code = btn.getAttribute("data-toggle-coupon");
      const current = btn.getAttribute("data-active") === "true";
      try {
        await update(ref(db, `coupons/${code}`), { active: !current });
        toast(current ? "Cupom pausado." : "Cupom ativado.");
      } catch {
        toast("Erro ao atualizar cupom.", true);
      }
    });
  });

  container.querySelectorAll("[data-delete-coupon]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const code = btn.getAttribute("data-delete-coupon");
      if (!confirm(`Excluir o cupom ${code}?`)) return;
      try {
        await remove(ref(db, `coupons/${code}`));
        toast("Cupom excluído.");
      } catch {
        toast("Erro ao excluir cupom.", true);
      }
    });
  });
}

// ==================== 5. SUPORTE ====================
document.querySelectorAll("[data-support-filter]").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentSupportFilter = btn.getAttribute("data-support-filter");
    document.querySelectorAll("[data-support-filter]").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    renderSupportTickets();
  });
});

function renderSupportTickets() {
  const container = $("supportTicketsContainer");
  if (!container) return;

  const filtered =
    currentSupportFilter === "all"
      ? allTickets
      : allTickets.filter((t) => (t.status || "open") === currentSupportFilter);

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-box">Nenhum chamado de suporte neste filtro.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((t) => {
      const status = t.status || "open";
      const isOpen = status === "open";
      return `
      <div class="ticket-card">
        <div class="ticket-head">
          <div>
            <strong>${escapeHtml(SUBJECT_LABELS[t.subject] || t.subject || "Suporte")}</strong>
            <div class="compact-item-meta">${escapeHtml(t.userEmail || "Visitante")} · ${formatDate(t.createdAt)}</div>
          </div>
          <span class="status-badge ${escapeHtml(status)}">${isOpen ? "Em aberto" : "Resolvido"}</span>
        </div>
        <div class="ticket-body">${escapeHtml(t.message || "")}</div>
        <div class="ticket-actions">
          <button class="btn-mini-action" data-toggle-ticket="${escapeHtml(t.id)}" data-status="${escapeHtml(status)}" type="button">
            ${isOpen ? "Marcar como resolvido" : "Reabrir chamado"}
          </button>
          <button class="btn-mini-danger" data-delete-ticket="${escapeHtml(t.id)}" type="button">Excluir</button>
        </div>
      </div>`;
    })
    .join("");

  container.querySelectorAll("[data-toggle-ticket]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-toggle-ticket");
      const nextStatus = btn.getAttribute("data-status") === "open" ? "resolved" : "open";
      try {
        await update(ref(db, `supportTickets/${id}`), { status: nextStatus });
        toast(nextStatus === "resolved" ? "Chamado resolvido." : "Chamado reaberto.");
      } catch {
        toast("Erro ao atualizar chamado.", true);
      }
    });
  });

  container.querySelectorAll("[data-delete-ticket]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-delete-ticket");
      if (!confirm("Excluir este chamado?")) return;
      try {
        await remove(ref(db, `supportTickets/${id}`));
        toast("Chamado excluído.");
      } catch {
        toast("Erro ao excluir chamado.", true);
      }
    });
  });
}