const $ = (id) => document.getElementById(id);

function showMessage(message, ok) {
  const el = $("message");
  if (!message) {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.textContent = message;
  el.classList.remove("hidden");
  el.style.color = ok ? "var(--ok)" : "";
  el.style.background = ok ? "#e7f6f0" : "";
}

async function load() {
  const serverUrl = await ExpenseExt.getServerUrl();
  $("server-url").value = serverUrl;
  const session = await ExpenseExt.getSession();
  $("account-state").textContent = session.token
    ? `Signed in as ${session.username}`
    : "Not signed in";
  $("sign-out").classList.toggle("hidden", !session.token);
}

$("options-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage("");
  const url = ExpenseExt.normalizeServerUrl($("server-url").value);
  if (!url) {
    showMessage("Enter a server URL.");
    return;
  }
  const current = await ExpenseExt.getServerUrl();
  if (url !== current) {
    const session = await ExpenseExt.getSession();
    if (session.token) {
      await ExpenseExt.clearSession();
      showMessage("Server saved. You were signed out; sign in again from the popup.", true);
    } else {
      showMessage("Server saved.", true);
    }
  } else {
    showMessage("Server saved.", true);
  }
  await ExpenseExt.setServerUrl(url);
  await load();
});

$("sign-out").addEventListener("click", async () => {
  await ExpenseExt.clearSession();
  showMessage("Signed out.", true);
  await load();
});

load();
