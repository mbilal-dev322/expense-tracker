const ExpenseExt = {
  DEFAULT_SERVER: "https://3000-e8e6c648-724d-4b01-877e-d6e47c59b862.p3.mlaiworld.com",

  normalizeServerUrl(input) {
    let url = String(input || "").trim();
    if (!url) return "";
    if (!/^https?:\/\//i.test(url)) {
      const local = /^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url);
      url = `${local ? "http" : "https"}://${url}`;
    }
    url = url.replace(/\/+$/, "");
    url = url.replace(/\/api$/i, "");
    return url;
  },

  async getServerUrl() {
    const data = await chrome.storage.sync.get({ serverUrl: this.DEFAULT_SERVER });
    return data.serverUrl || this.DEFAULT_SERVER;
  },

  async setServerUrl(url) {
    await chrome.storage.sync.set({ serverUrl: url });
  },

  async getSession() {
    return chrome.storage.local.get({ token: "", username: "" });
  },

  async saveSession(token, username) {
    await chrome.storage.local.set({ token, username });
  },

  async clearSession() {
    await chrome.storage.local.remove(["token", "username"]);
  },

  async ensureOriginPermission(serverUrl) {
    const origin = new URL(serverUrl).origin;
    const has = await chrome.permissions.contains({ origins: [`${origin}/*`] });
    if (has) return true;
    return chrome.permissions.request({ origins: [`${origin}/*`] });
  },

  async api(serverUrl, path, options = {}) {
    const { method = "GET", body, token } = options;
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Token ${token}`;
    const res = await fetch(`${serverUrl}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail =
        (typeof data.error === "string" && data.error) ||
        Object.values(data).flat().join(" ") ||
        `Request failed (${res.status})`;
      const err = new Error(detail);
      err.status = res.status;
      throw err;
    }
    return data;
  },

  money(value) {
    return Number(value || 0).toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
    });
  },

  todayIso() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  },
};
