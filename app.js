const STORAGE = {
  apiUrl: "pwfms_api_url",
  token: "pwfms_token",
  user: "pwfms_user",
};

const roles = {
  admin: "Admin",
  warehouse_manager: "Warehouse Manager",
  sales_manager: "Sales Manager",
  machine_operator: "Machine Operator",
};

const navItems = [
  { id: "dashboard", label: "Dashboard", roles: ["admin", "warehouse_manager", "sales_manager", "machine_operator"] },
  { id: "inventory", label: "Inventory", roles: ["admin", "warehouse_manager", "machine_operator"] },
  { id: "materials", label: "Raw Materials", roles: ["admin", "warehouse_manager", "machine_operator"] },
  { id: "production", label: "Production", roles: ["admin", "warehouse_manager", "machine_operator"] },
  { id: "orders", label: "Sales Orders", roles: ["admin", "warehouse_manager", "sales_manager"] },
  { id: "prices", label: "Prices", roles: ["admin"] },
  { id: "users", label: "Users", roles: ["admin"] },
  { id: "audit", label: "Audit Logs", roles: ["admin"] },
];

let apiBase = cleanUrl(localStorage.getItem(STORAGE.apiUrl) || window.PWFMS_API_URL || "http://localhost:4000");
let token = localStorage.getItem(STORAGE.token) || "";
let user = JSON.parse(localStorage.getItem(STORAGE.user) || "null");
let currentView = "dashboard";
let cache = {};

const loginScreen = document.querySelector("#loginScreen");
const appShell = document.querySelector("#appShell");
const loginForm = document.querySelector("#loginForm");
const loginError = document.querySelector("#loginError");
const apiUrlInput = document.querySelector("#apiUrl");
const usernameInput = document.querySelector("#username");
const passwordInput = document.querySelector("#password");
const navList = document.querySelector("#navList");
const viewRoot = document.querySelector("#viewRoot");
const pageTitle = document.querySelector("#pageTitle");
const notice = document.querySelector("#notice");
const modal = document.querySelector("#recordModal");
const modalForm = document.querySelector("#modalForm");
const modalBody = document.querySelector("#modalBody");
const modalTitle = document.querySelector("#modalTitle");
const modalEyebrow = document.querySelector("#modalEyebrow");
const sidebar = document.querySelector(".sidebar");

apiUrlInput.value = apiBase;

document.querySelector("#menuButton").addEventListener("click", () => sidebar.classList.toggle("open"));
document.querySelector("#logoutButton").addEventListener("click", logout);
document.querySelector("#refreshButton").addEventListener("click", () => render(true));
document.querySelector("#primaryActionButton").addEventListener("click", openPrimaryAction);
document.querySelector("#closeModalButton").addEventListener("click", () => modal.close());
document.querySelector("#cancelModalButton").addEventListener("click", () => modal.close());

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.hidden = true;
  apiBase = cleanUrl(apiUrlInput.value);
  try {
    const result = await request("/auth/login", {
      method: "POST",
      auth: false,
      body: { username: usernameInput.value, password: passwordInput.value },
    });
    token = result.token;
    user = result.user;
    localStorage.setItem(STORAGE.apiUrl, apiBase);
    localStorage.setItem(STORAGE.token, token);
    localStorage.setItem(STORAGE.user, JSON.stringify(user));
    showApp();
  } catch (error) {
    loginError.textContent = error.message;
    loginError.hidden = false;
  }
});

navList.addEventListener("click", (event) => {
  const item = event.target.closest("[data-view]");
  if (!item) return;
  currentView = item.dataset.view;
  sidebar.classList.remove("open");
  render();
});

function cleanUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

async function request(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  if (options.auth !== false && token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${apiBase}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function canSee(item) {
  return user && item.roles.includes(user.role);
}

function canRole(...allowed) {
  return allowed.includes(user.role);
}

function showApp() {
  loginScreen.hidden = true;
  appShell.hidden = false;
  document.querySelector("#signedInUser").textContent = user.name;
  document.querySelector("#signedInRole").textContent = roles[user.role] || user.role;
  document.querySelector("#apiBadge").textContent = apiBase.replace(/^https?:\/\//, "");
  renderNav();
  if (!navItems.some((item) => item.id === currentView && canSee(item))) currentView = navItems.find(canSee)?.id || "dashboard";
  render(true);
}

function logout() {
  localStorage.removeItem(STORAGE.token);
  localStorage.removeItem(STORAGE.user);
  token = "";
  user = null;
  cache = {};
  appShell.hidden = true;
  loginScreen.hidden = false;
}

function renderNav() {
  navList.innerHTML = navItems.filter(canSee).map((item) => `<button class="nav-item" data-view="${item.id}">${item.label}</button>`).join("");
}

async function loadCommon(force = false) {
  const needs = new Set(["dashboard", currentView]);
  if (["materials", "production"].includes(currentView)) needs.add("materials");
  if (currentView === "materials") needs.add("materialRequests");
  if (currentView === "orders") needs.add("inventory");
  const loaders = {
    dashboard: () => request("/dashboard"),
    inventory: () => request("/inventory"),
    materials: () => request("/raw-materials"),
    production: () => request("/production-batches"),
    orders: () => request("/sales-orders"),
    prices: () => request("/settings/prices"),
    users: () => request("/users"),
    audit: () => request("/audit-logs"),
    materialRequests: () => request("/material-requests"),
  };
  for (const key of needs) {
    if (force || !cache[key]) cache[key] = await loaders[key]();
  }
}

async function render(force = false) {
  if (!user) return;
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === currentView));
  pageTitle.textContent = navItems.find((item) => item.id === currentView)?.label || "Dashboard";
  document.querySelector("#primaryActionButton").textContent = primaryActionLabel();
  try {
    viewRoot.innerHTML = `<section class="panel"><h2>Loading...</h2></section>`;
    await loadCommon(force);
    const views = { dashboard: renderDashboard, inventory: renderInventory, materials: renderMaterials, production: renderProduction, orders: renderOrders, prices: renderPrices, users: renderUsers, audit: renderAudit };
    views[currentView]();
  } catch (error) {
    viewRoot.innerHTML = `<section class="panel"><h2>Unable to load</h2><p>${escapeHtml(error.message)}</p></section>`;
    if (error.message.includes("Authentication")) logout();
  }
}

function renderDashboard() {
  const data = cache.dashboard;
  const kpis = [kpi("Finished stock", fmt(data.kpis.finishedGoodsStock), "Bags in warehouse")];
  if (user.role !== "sales_manager") {
    kpis.push(kpi("Pending raw requests", data.kpis.pendingMaterialRequests, "Awaiting release"));
    kpis.push(kpi("Production receipts", data.kpis.pendingProductionReceipts, "Awaiting warehouse"));
  }
  if (user.role !== "machine_operator") {
    kpis.push(kpi("Pending sales orders", data.kpis.pendingSalesOrders, "Awaiting warehouse"));
    kpis.push(kpi("Dispatched orders", data.kpis.dispatchedOrders, "Awaiting driver report"));
  }
  if (user.role === "admin" || user.role === "sales_manager") {
    kpis.push(kpi("Cash received", money(data.kpis.cashRevenue || 0), "Cash + redeemed credit"));
    kpis.push(kpi("Credit outstanding", money(data.kpis.creditOutstanding || 0), "Unpaid credit sales"));
    kpis.push(kpi("Daily sales", data.kpis.dailySales ? fmt(data.kpis.dailySales.soldBags) : "0", "Bags sold latest day"));
  }
  viewRoot.innerHTML = `
    <div class="kpi-grid">${kpis.join("")}</div>
    <div class="content-grid">
      <section class="panel">
        <div class="panel-header"><h2>Operations Queue</h2><span class="badge info">${roles[user.role]}</span></div>
        <div class="status-list">
          ${user.role !== "sales_manager" ? statusItem("Raw material requests", `${data.alerts.pendingMaterialRequests.length} pending`, data.alerts.pendingMaterialRequests.length ? "warn" : "ok") : ""}
          ${user.role !== "sales_manager" ? statusItem("Production receipts", `${data.alerts.pendingProductionReceipts.length} waiting`, data.alerts.pendingProductionReceipts.length ? "warn" : "ok") : ""}
          ${user.role !== "machine_operator" ? statusItem("Sales orders", `${data.alerts.pendingSalesOrders.length} pending`, data.alerts.pendingSalesOrders.length ? "warn" : "ok") : ""}
          ${user.role !== "machine_operator" ? statusItem("Driver reports", `${data.alerts.dispatchedOrders.length} awaiting close`, data.alerts.dispatchedOrders.length ? "warn" : "ok") : ""}
          ${user.role !== "sales_manager" ? statusItem("Low raw materials", `${data.alerts.lowRawMaterials.length} items`, data.alerts.lowRawMaterials.length ? "bad" : "ok") : ""}
        </div>
      </section>
      <section class="panel">
        <div class="panel-header"><h2>${user.role === "admin" ? "Daily Sales" : "Connection"}</h2><span class="badge ok">Live</span></div>
        <div class="status-list">
          ${user.role === "admin" ? data.dailySales.slice(0, 5).map((day) => statusItem(day.date, `${fmt(day.soldBags)} sold - cash ${money(day.cashRevenue)} - credit ${money(day.creditRevenue)}`, "info")).join("") : ""}
          ${user.role !== "admin" ? statusItem("API", apiBase, "info") : ""}
          ${user.role !== "admin" ? statusItem("Role", roles[user.role] || user.role, "info") : ""}
        </div>
      </section>
    </div>
  `;
}

function renderInventory() {
  const data = cache.inventory;
  const rows = [
    ["Finished sachet water", "Bags", fmt(data.finishedGoodsStock), "Finished goods", badge(data.finishedGoodsStock < 300 ? "Low" : "Healthy", data.finishedGoodsStock < 300 ? "warn" : "ok")],
    ...data.rawMaterials.map((m) => [m.name, m.unit, fmt(m.stock), "Raw material", badge(m.stock <= m.reorderLevel ? "Reorder" : "Healthy", m.stock <= m.reorderLevel ? "warn" : "ok")]),
  ];
  viewRoot.innerHTML = tablePanel("Live inventory", "", ["Item", "Unit", "Stock", "Category", "Status"], rows);
}

function renderMaterials() {
  const materials = cache.materials.rawMaterials;
  const requests = cache.materialRequests.requests;
  const actions = [
    canRole("warehouse_manager", "admin") ? `<button class="ghost-button" onclick="openModal('materialInflow')">Record inflow</button>` : "",
    canRole("warehouse_manager", "admin") ? `<button class="primary-button" onclick="openModal('releaseMaterial')">Release material</button>` : "",
    canRole("machine_operator") ? `<button class="primary-button" onclick="openModal('materialRequest')">Request material</button>` : "",
    canRole("machine_operator") ? `<button class="ghost-button" onclick="openModal('returnMaterial')">Return unused</button>` : "",
    canRole("machine_operator", "admin") ? `<button class="ghost-button" onclick="openModal('cancelMaterial')">Cancel request</button>` : "",
  ].join("");
  viewRoot.innerHTML = `
    ${tablePanel("Raw materials", actions, ["Material", "Unit", "Stock", "Reorder", "Status"], materials.map((m) => [m.name, m.unit, fmt(m.stock), fmt(m.reorderLevel), badge(m.stock <= m.reorderLevel ? "Reorder" : "Healthy", m.stock <= m.reorderLevel ? "warn" : "ok")]))}
    ${tablePanel("Material requests", "", ["ID", "Material", "Requested By", "Requested", "Released", "Returned", "Status"], requests.map((r) => [`#${r.id}`, r.material?.name || "-", r.requestedBy?.name || "-", fmt(r.requestedQuantity), fmt(r.releasedQuantity), fmt(r.returnedQuantity), statusBadge(r.status)]))}
  `;
}

function renderProduction() {
  const batches = cache.production.batches;
  const actions = [
    canRole("machine_operator") ? `<button class="primary-button" onclick="openModal('production')">Record production</button>` : "",
    canRole("warehouse_manager", "admin") ? `<button class="primary-button" onclick="openModal('receiveProduction')">Receive production</button>` : "",
  ].join("");
  viewRoot.innerHTML = tablePanel("Production batches", actions, ["ID", "Operator", "Quantity", "Status", "Received By", "Date"], batches.map((b) => [`#${b.id}`, b.operator?.name || "-", fmt(b.quantityProduced), statusBadge(b.status), b.receivedBy?.name || "-", dateOnly(b.createdAt)]));
}

function renderOrders() {
  const orders = cache.orders.orders;
  const actions = [
    canRole("sales_manager") ? `<button class="primary-button" onclick="openModal('salesOrder')">Raise order</button>` : "",
    canRole("sales_manager", "admin") ? `<button class="ghost-button" onclick="openModal('cancelOrder')">Cancel order</button>` : "",
    canRole("warehouse_manager", "admin") ? `<button class="primary-button" onclick="openModal('fulfillOrder')">Fulfill order</button>` : "",
    canRole("sales_manager") ? `<button class="ghost-button" onclick="openModal('closeDispatch')">Close driver report</button>` : "",
    canRole("sales_manager") ? `<button class="ghost-button" onclick="openModal('creditPayment')">Redeem credit</button>` : "",
    canRole("warehouse_manager", "admin") ? `<button class="ghost-button" onclick="openModal('warehouseDamage')">Warehouse damage</button>` : "",
  ].join("");
  viewRoot.innerHTML = tablePanel(
    "Sales orders",
    actions,
    ["ID", "Source", "Customer / Driver", "Ordered", "Dispatched", "Cash Sold", "Credit Sold", "Credit Paid", "Returned", "Damaged", "Destroyed", "Cash", "Credit", "Status"],
    orders.map((o) => [
      `#${o.id}`,
      labelSource(o.source),
      o.customerName,
      fmt(o.quantityOrdered),
      fmt(o.quantityFulfilled),
      fmt(o.cashSoldQuantity),
      fmt(o.creditSoldQuantity),
      fmt(o.creditPaidQuantity),
      fmt(o.returnedQuantity),
      fmt(o.damagedQuantity),
      fmt(o.destroyedQuantity),
      money((o.cashSalesTotal || 0) + (o.creditPaidTotal || 0)),
      money(Math.max(0, (o.creditSoldQuantity || 0) - (o.creditPaidQuantity || 0)) * (o.unitPrice || 0)),
      statusBadge(o.status),
    ])
  );
}

function renderPrices() {
  const p = cache.prices.prices;
  viewRoot.innerHTML = `
    <div class="summary-strip">${summary("Walk-in price", money(p.walkInBag))}${summary("Driver price", money(p.dispatchDriverBag))}${summary("Admin control", "Enabled")}</div>
    <section class="panel"><div class="panel-header"><h2>Price Settings</h2><button class="primary-button" onclick="openModal('prices')">Update prices</button></div></section>
  `;
}

function renderUsers() {
  viewRoot.innerHTML = tablePanel(
    "Users",
    `<button class="primary-button" onclick="openModal('user')">Create user</button><button class="ghost-button" onclick="openModal('resetPassword')">Reset password</button><button class="ghost-button" onclick="openModal('downloadReport')">Download report</button>`,
    ["ID", "Name", "Username", "Role", "Status"],
    cache.users.users.map((u) => [`#${u.id}`, u.name, u.username, roles[u.role] || u.role, badge(u.status, u.status === "active" ? "ok" : "bad")])
  );
}

function renderAudit() {
  viewRoot.innerHTML = tablePanel("Audit logs", "", ["Time", "User", "Action", "Details"], cache.audit.auditLogs.slice().reverse().map((a) => [dateTime(a.createdAt), a.actor?.name || "System", a.action, a.details]));
}

function primaryActionLabel() {
  if (user.role === "machine_operator") return "Request material";
  if (user.role === "sales_manager") return "Raise order";
  if (user.role === "warehouse_manager") return "Fulfill order";
  return "Admin action";
}

async function openPrimaryAction() {
  await ensureModalData();
  const actions = { machine_operator: "materialRequest", sales_manager: "salesOrder", warehouse_manager: "fulfillOrder", admin: "prices" };
  openModal(actions[user.role]);
}

async function ensureModalData() {
  if (user.role === "warehouse_manager" || user.role === "admin") {
    cache.orders ||= await request("/sales-orders");
    cache.materials ||= await request("/raw-materials");
    cache.materialRequests ||= await request("/material-requests");
    cache.prices ||= user.role === "admin" ? await request("/settings/prices") : cache.prices;
    cache.users ||= user.role === "admin" ? await request("/users") : cache.users;
  }
  if (user.role === "sales_manager") cache.orders ||= await request("/sales-orders");
  if (user.role === "machine_operator") {
    cache.materials ||= await request("/raw-materials");
    cache.materialRequests ||= await request("/material-requests");
  }
}

async function openModal(type) {
  await ensureModalData();
  const c = modalConfigs()[type];
  if (!c) return;
  modalTitle.textContent = c.title;
  modalEyebrow.textContent = c.eyebrow;
  modalBody.innerHTML = c.body;
  modalForm.onsubmit = async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(modalForm).entries());
    try {
      await c.submit(values);
      modal.close();
      cache = {};
      await render(true);
      flash("Saved successfully.");
    } catch (error) {
      flash(error.message, true);
    }
  };
  modal.showModal();
}

function modalConfigs() {
  const materials = cache.materials?.rawMaterials || cache.inventory?.rawMaterials || [];
  const requests = cache.materialRequests?.requests || [];
  const batches = cache.production?.batches || [];
  const orders = cache.orders?.orders || [];
  return {
    materialInflow: {
      title: "Record raw material inflow",
      eyebrow: "Warehouse",
      body: form([select("materialId", "Material", materialOptions(materials)), input("quantity", "Quantity", "number"), textarea("note", "Note", false)]),
      submit: (v) => request("/raw-materials/inflow", { method: "POST", body: { materialId: Number(v.materialId), quantity: Number(v.quantity), note: v.note } }),
    },
    materialRequest: {
      title: "Request raw material",
      eyebrow: "Machine Operator",
      body: form([select("materialId", "Material", materialOptions(materials)), input("quantity", "Quantity needed", "number"), textarea("note", "Note", false)]),
      submit: (v) => request("/material-requests", { method: "POST", body: { materialId: Number(v.materialId), quantity: Number(v.quantity), note: v.note } }),
    },
    cancelMaterial: {
      title: "Cancel raw material request",
      eyebrow: "Machine Operator",
      body: form([select("requestId", "Pending request", requestOptions(requests.filter((r) => r.status === "pending" && r.releasedQuantity === 0)))]),
      submit: (v) => request(`/material-requests/${v.requestId}/cancel`, { method: "PATCH" }),
    },
    releaseMaterial: {
      title: "Release material to operator",
      eyebrow: "Warehouse",
      body: form([select("requestId", "Pending request", requestOptions(requests.filter((r) => ["pending", "part_released"].includes(r.status)))), input("quantity", "Quantity released", "number")]),
      submit: (v) => request(`/material-requests/${v.requestId}/release`, { method: "PATCH", body: { quantity: Number(v.quantity) } }),
    },
    returnMaterial: {
      title: "Return unused material",
      eyebrow: "Machine Operator",
      body: form([select("requestId", "Released request", requestOptions(requests.filter((r) => r.releasedQuantity > r.returnedQuantity))), input("quantity", "Quantity returned", "number")]),
      submit: (v) => request(`/material-requests/${v.requestId}/return`, { method: "PATCH", body: { quantity: Number(v.quantity) } }),
    },
    production: {
      title: "Record production",
      eyebrow: "Machine Operator",
      body: form([input("quantityProduced", "Quantity produced", "number"), textarea("note", "Note", false)]),
      submit: (v) => request("/production-batches", { method: "POST", body: { quantityProduced: Number(v.quantityProduced), note: v.note } }),
    },
    receiveProduction: {
      title: "Receive production",
      eyebrow: "Warehouse",
      body: form([select("batchId", "Pending batch", batchOptions(batches.filter((b) => b.status === "pending_receipt")))]),
      submit: (v) => request(`/production-batches/${v.batchId}/receive`, { method: "PATCH" }),
    },
    salesOrder: {
      title: "Raise sales order",
      eyebrow: "Sales Manager",
      body: form([select("source", "Source", `<option value="dispatch_driver">Dispatch driver</option><option value="walk_in_customer">Walk-in customer</option>`), input("customerName", "Customer or driver"), input("quantityOrdered", "Quantity ordered", "number")]),
      submit: (v) => request("/sales-orders", { method: "POST", body: { source: v.source, customerName: v.customerName, quantityOrdered: Number(v.quantityOrdered) } }),
    },
    cancelOrder: {
      title: "Cancel sales order",
      eyebrow: "Sales Manager",
      body: form([select("orderId", "Pending order", orderOptions(orders.filter((o) => o.status === "pending")))]),
      submit: (v) => request(`/sales-orders/${v.orderId}/cancel`, { method: "PATCH" }),
    },
    fulfillOrder: {
      title: "Fulfill sales order",
      eyebrow: "Warehouse",
      body: form([select("orderId", "Pending order", orderOptions(orders.filter((o) => o.status === "pending"))), input("quantityFulfilled", "Quantity fulfilled", "number")]),
      submit: (v) => request(`/sales-orders/${v.orderId}/fulfill`, { method: "PATCH", body: { quantityFulfilled: Number(v.quantityFulfilled) } }),
    },
    closeDispatch: {
      title: "Close driver report",
      eyebrow: "Sales Manager",
      body: form([select("orderId", "Dispatched order", orderOptions(orders.filter((o) => o.status === "dispatched"))), input("cashSoldQuantity", "Cash sold bags", "number", "0"), input("creditSoldQuantity", "Credit sold bags", "number", "0"), input("returnedQuantity", "Returned bags", "number", "0"), input("damagedQuantity", "Damaged bags", "number", "0"), input("destroyedQuantity", "Destroyed/linkage bags", "number", "0")]),
      submit: (v) => request(`/sales-orders/${v.orderId}/close-dispatch`, { method: "PATCH", body: { cashSoldQuantity: Number(v.cashSoldQuantity), creditSoldQuantity: Number(v.creditSoldQuantity), returnedQuantity: Number(v.returnedQuantity), damagedQuantity: Number(v.damagedQuantity), destroyedQuantity: Number(v.destroyedQuantity) } }),
    },
    creditPayment: {
      title: "Redeem credit sale",
      eyebrow: "Sales Manager",
      body: form([select("orderId", "Credit order", orderOptions(orders.filter((o) => (o.creditSoldQuantity || 0) > (o.creditPaidQuantity || 0)))), input("paidQuantity", "Paid credit bags", "number"), textarea("note", "Note", false)]),
      submit: (v) => request(`/sales-orders/${v.orderId}/credit-payment`, { method: "PATCH", body: { paidQuantity: Number(v.paidQuantity), note: v.note } }),
    },
    warehouseDamage: {
      title: "Record warehouse damage",
      eyebrow: "Warehouse",
      body: form([input("quantity", "Damaged quantity", "number"), textarea("note", "Note", false)]),
      submit: (v) => request("/warehouse-damages", { method: "POST", body: { quantity: Number(v.quantity), note: v.note } }),
    },
    prices: {
      title: "Update selling prices",
      eyebrow: "Admin",
      body: form([input("walkInBag", "Walk-in price", "number", cache.prices?.prices?.walkInBag || ""), input("dispatchDriverBag", "Driver price", "number", cache.prices?.prices?.dispatchDriverBag || "")]),
      submit: (v) => request("/settings/prices", { method: "PATCH", body: { walkInBag: Number(v.walkInBag), dispatchDriverBag: Number(v.dispatchDriverBag) } }),
    },
    user: {
      title: "Create user",
      eyebrow: "Admin",
      body: form([input("name", "Full name"), input("username", "Username"), select("role", "Role", `<option value="admin">Admin</option><option value="warehouse_manager">Warehouse Manager</option><option value="sales_manager">Sales Manager</option><option value="machine_operator">Machine Operator</option>`), input("password", "Password", "text", "1234")]),
      submit: (v) => request("/users", { method: "POST", body: v }),
    },
    resetPassword: {
      title: "Reset password",
      eyebrow: "Admin",
      body: form([select("userId", "User", userOptions(cache.users?.users || [])), input("password", "New password", "text", "1234")]),
      submit: (v) => request(`/users/${v.userId}/reset-password`, { method: "PATCH", body: { password: v.password } }),
    },
    downloadReport: {
      title: "Download user report",
      eyebrow: "Admin",
      body: form([select("userId", "User", `<option value="">All users</option>${userOptions(cache.users?.users || [])}`)]),
      submit: async (v) => {
        const query = v.userId ? `?userId=${v.userId}` : "";
        const report = await request(`/reports/user-activity${query}`);
        downloadJson(`pwfms-user-report-${v.userId || "all"}.json`, report);
      },
    },
  };
}

function form(fields) {
  return `<div class="form-grid">${fields.join("")}</div>`;
}

function input(name, label, type = "text", value = "") {
  return `<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" value="${escapeAttr(value)}" min="${type === "number" ? "0" : ""}" required /></div>`;
}

function textarea(name, label, required = true) {
  return `<div class="field full"><label for="${name}">${label}</label><textarea id="${name}" name="${name}" ${required ? "required" : ""}></textarea></div>`;
}

function select(name, label, options) {
  return `<div class="field"><label for="${name}">${label}</label><select id="${name}" name="${name}" required>${options || `<option value="">No records available</option>`}</select></div>`;
}

function materialOptions(items) {
  return items.map((m) => `<option value="${m.id}">${escapeHtml(m.name)} (${fmt(m.stock)} ${escapeHtml(m.unit)})</option>`).join("");
}

function requestOptions(items) {
  return items.map((r) => `<option value="${r.id}">#${r.id} - ${escapeHtml(r.material?.name || "Material")} (${fmt(r.requestedQuantity)})</option>`).join("");
}

function batchOptions(items) {
  return items.map((b) => `<option value="${b.id}">#${b.id} - ${fmt(b.quantityProduced)} bags</option>`).join("");
}

function orderOptions(items) {
  return items.map((o) => `<option value="${o.id}">#${o.id} - ${escapeHtml(o.customerName)} (${fmt(o.quantityFulfilled || o.quantityOrdered)} bags)</option>`).join("");
}

function userOptions(items) {
  return items.map((u) => `<option value="${u.id}">${escapeHtml(u.name)} - ${escapeHtml(roles[u.role] || u.role)}</option>`).join("");
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function kpi(label, value, hint) {
  return `<article class="kpi-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(hint)}</small></article>`;
}

function summary(label, value) {
  return `<div class="summary-item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function statusItem(title, body, tone) {
  return `<div class="status-item"><div><strong>${escapeHtml(title)}</strong><span>${escapeHtml(body)}</span></div>${badge(tone === "ok" ? "Clear" : tone === "bad" ? "Urgent" : "Review", tone)}</div>`;
}

function tablePanel(title, action, headers, rows) {
  const body = rows.length ? rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${headers.length}">No records yet.</td></tr>`;
  return `<section class="table-panel"><div class="table-header"><h2>${escapeHtml(title)}</h2><div class="toolbar">${action}</div></div><div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div></section>`;
}

function badge(text, tone) {
  return `<span class="badge ${tone}">${escapeHtml(text)}</span>`;
}

function statusBadge(status) {
  const tone = ["pending", "pending_receipt", "part_released", "dispatched"].includes(status) ? "warn" : status === "cancelled" || status === "rejected" ? "bad" : "ok";
  return badge(String(status || "").replaceAll("_", " "), tone);
}

function labelSource(source) {
  return source === "walk_in_customer" ? "Walk-in customer" : "Dispatch driver";
}

function money(value) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(value || 0));
}

function fmt(value) {
  return new Intl.NumberFormat("en-NG").format(Number(value || 0));
}

function dateOnly(value) {
  return value ? new Date(value).toLocaleDateString() : "-";
}

function dateTime(value) {
  return value ? new Date(value).toLocaleString() : "-";
}

function flash(message, isError = false) {
  notice.textContent = message;
  notice.classList.toggle("error", isError);
  notice.hidden = false;
  setTimeout(() => {
    notice.hidden = true;
    notice.classList.remove("error");
  }, 3500);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

if (token && user) showApp();
