const BASE = import.meta.env.VITE_API_URL || "/api";

let token = localStorage.getItem("token") || "";

export function setToken(t) {
  token = t || "";
  if (t) localStorage.setItem("token", t);
  else localStorage.removeItem("token");
}

export function getToken() {
  return token;
}

export function getUsername() {
  return localStorage.getItem("username") || "";
}

export function setUsername(u) {
  if (u) localStorage.setItem("username", u);
  else localStorage.removeItem("username");
}

function toQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) qs.set(key, value);
  });
  const s = qs.toString();
  return s ? `?${s}` : "";
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Token ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data.error === "string"
        ? data.error
        : Object.entries(data)
            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(" ") : v}`)
            .join("; ") || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

export const api = {
  register: (username, password) =>
    request("/auth/register/", { method: "POST", body: JSON.stringify({ username, password }) }),
  login: (username, password) =>
    request("/auth/login/", { method: "POST", body: JSON.stringify({ username, password }) }),
  expenses: (params = {}) => request(`/expenses/${toQuery(params)}`),
  createExpense: (data) => request("/expenses/", { method: "POST", body: JSON.stringify(data) }),
  updateExpense: (id, data) =>
    request(`/expenses/${id}/`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteExpense: (id) => request(`/expenses/${id}/`, { method: "DELETE" }),
  categories: () => request("/categories/"),
  createCategory: (name) =>
    request("/categories/", { method: "POST", body: JSON.stringify({ name }) }),
  summary: () => request("/summary/"),
  createBudget: (data) => request("/budgets/", { method: "POST", body: JSON.stringify(data) }),
  updateBudget: (id, data) =>
    request(`/budgets/${id}/`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteBudget: (id) => request(`/budgets/${id}/`, { method: "DELETE" }),
  exportExpenses: async () => {
    const res = await fetch(`${BASE}/expenses/export/`, {
      headers: token ? { Authorization: `Token ${token}` } : {},
    });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return res.blob();
  },
};
