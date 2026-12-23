const $ = (id) => document.getElementById(id);

let serverUrl = ExpenseExt.DEFAULT_SERVER;
let token = "";

function showError(message) {
  const el = $("error");
  if (!message) {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.textContent = message;
  el.classList.remove("hidden");
}

function showLogin(message) {
  $("app-view").classList.add("hidden");
  $("user-box").classList.add("hidden");
  $("login-view").classList.remove("hidden");
  showError(message || "");
}

function showApp() {
  $("login-view").classList.add("hidden");
  $("app-view").classList.remove("hidden");
  $("user-box").classList.remove("hidden");
}

function renderSummary(summary) {
  $("stat-month").textContent = ExpenseExt.money(summary.this_month);
  $("stat-total").textContent = ExpenseExt.money(summary.total);
  $("stat-count").textContent = String(summary.count);

  const list = $("budget-list");
  list.textContent = "";
  const budgets = summary.budgets || [];
  $("no-budgets").classList.toggle("hidden", budgets.length > 0);
  budgets.forEach((b) => {
    const pct = b.monthly_limit > 0 ? (Number(b.spent) / Number(b.monthly_limit)) * 100 : 0;
    const li = document.createElement("li");
    if (b.over_budget) li.className = "over";

    const row = document.createElement("div");
    row.className = "budget-row";
    const name = document.createElement("span");
    name.className = "budget-name";
    name.textContent = b.category_name;
    const amount = document.createElement("span");
    amount.className = "budget-amount";
    amount.textContent = `${ExpenseExt.money(b.spent)} / ${ExpenseExt.money(b.monthly_limit)}`;
    row.append(name, amount);

    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = `bar-fill${b.over_budget ? " danger" : ""}`;
    fill.style.width = `${Math.max(Math.min(pct, 100), 2)}%`;
    track.append(fill);

    const meta = document.createElement("div");
    meta.className = "budget-meta";
    meta.textContent = b.over_budget
      ? `Over by ${ExpenseExt.money(Math.abs(Number(b.remaining)))}`
      : `${ExpenseExt.money(b.remaining)} left`;

    li.append(row, track, meta);
    list.append(li);
  });
}

function renderExpenses(expenses) {
  const list = $("expense-list");
  list.textContent = "";
  const recent = expenses.slice(0, 5);
  $("no-expenses").classList.toggle("hidden", recent.length > 0);
  recent.forEach((x) => {
    const li = document.createElement("li");

    const main = document.createElement("div");
    main.className = "expense-main";
    const title = document.createElement("span");
    title.className = "expense-title";
    title.textContent = x.title;
    title.title = x.title;
    const meta = document.createElement("span");
    meta.className = "expense-meta";
    meta.textContent = `${x.date} · ${x.category_name || "Uncategorized"}`;
    main.append(title, meta);

    const side = document.createElement("div");
    side.className = "expense-side";
    const amount = document.createElement("span");
    amount.className = "expense-amount";
    amount.textContent = ExpenseExt.money(x.amount);
    const del = document.createElement("button");
    del.type = "button";
    del.className = "link danger";
    del.textContent = "Delete";
    del.addEventListener("click", async () => {
      try {
        await ExpenseExt.api(serverUrl, `/expenses/${x.id}/`, { method: "DELETE", token });
        await loadAll();
      } catch (err) {
        showError(err.message);
      }
    });
    side.append(amount, del);

    li.append(main, side);
    list.append(li);
  });
}

function renderCategories(categories, selected) {
  const select = $("add-category");
  select.textContent = "";
  const none = document.createElement("option");
  none.value = "";
  none.textContent = "Uncategorized";
  select.append(none);
  categories.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = String(c.id);
    opt.textContent = c.name;
    select.append(opt);
  });
  if (selected) select.value = selected;
}

async function loadAll() {
  showError("");
  const [summary, categories, expenses] = await Promise.all([
    ExpenseExt.api(serverUrl, "/summary/", { token }),
    ExpenseExt.api(serverUrl, "/categories/", { token }),
    ExpenseExt.api(serverUrl, "/expenses/", { token }),
  ]);
  renderSummary(summary);
  renderCategories(categories, $("add-category").value);
  renderExpenses(expenses);
}

async function start() {
  serverUrl = await ExpenseExt.getServerUrl();
  $("server-url").value = serverUrl;
  $("add-date").value = ExpenseExt.todayIso();

  const session = await ExpenseExt.getSession();
  if (!session.token) {
    showLogin("");
    return;
  }
  token = session.token;
  $("user-name").textContent = session.username;
  showApp();
  try {
    await loadAll();
  } catch (err) {
    if (err.status === 401) {
      await ExpenseExt.clearSession();
      token = "";
      showLogin("Session expired. Sign in again.");
    } else {
      showError(err.message);
    }
  }
}

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");
  const url = ExpenseExt.normalizeServerUrl($("server-url").value);
  if (!url) {
    showError("Enter the server URL.");
    return;
  }
  try {
    const granted = await ExpenseExt.ensureOriginPermission(url);
    if (!granted) {
      showError("Permission to reach this server was denied.");
      return;
    }
    const res = await ExpenseExt.api(url, "/auth/login/", {
      method: "POST",
      body: {
        username: $("login-username").value.trim(),
        password: $("login-password").value,
      },
    });
    serverUrl = url;
    await ExpenseExt.setServerUrl(url);
    await ExpenseExt.saveSession(res.token, res.username);
    token = res.token;
    $("user-name").textContent = res.username;
    $("login-password").value = "";
    showApp();
    await loadAll();
  } catch (err) {
    showError(err.message);
  }
});

$("sign-out").addEventListener("click", async () => {
  await ExpenseExt.clearSession();
  token = "";
  showLogin("");
});

$("add-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");
  const btn = $("add-btn");
  btn.disabled = true;
  try {
    await ExpenseExt.api(serverUrl, "/expenses/", {
      method: "POST",
      token,
      body: {
        title: $("add-title").value.trim(),
        amount: $("add-amount").value,
        date: $("add-date").value,
        notes: $("add-notes").value.trim(),
        category: $("add-category").value ? Number($("add-category").value) : null,
      },
    });
    $("add-title").value = "";
    $("add-amount").value = "";
    $("add-notes").value = "";
    await loadAll();
  } catch (err) {
    if (err.status === 401) {
      await ExpenseExt.clearSession();
      token = "";
      showLogin("Session expired. Sign in again.");
    } else {
      showError(err.message);
    }
  } finally {
    btn.disabled = false;
  }
});

$("open-app").addEventListener("click", () => {
  const target = serverUrl;
  if (target) chrome.tabs.create({ url: target });
});

start();
