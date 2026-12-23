import { useEffect, useState } from "react";
import {
  api,
  getToken,
  getUsername,
  setToken,
  setUsername,
} from "./api";
import { periodRange } from "./format";
import Dashboard from "./components/Dashboard";
import Budgets from "./components/Budgets";
import ExpenseForm from "./components/ExpenseForm";
import ExpenseList from "./components/ExpenseList";

const EMPTY_FORM = {
  title: "",
  amount: "",
  date: new Date().toISOString().slice(0, 10),
  category: "",
  notes: "",
};
const EMPTY_FILTERS = { search: "", category: "", period: "all" };

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [error, setError] = useState("");
  const [mode, setMode] = useState("login");

  if (!authed) {
    return (
      <AuthScreen
        mode={mode}
        setMode={setMode}
        error={error}
        setError={setError}
        onAuthed={() => setAuthed(true)}
      />
    );
  }
  return (
    <Main
      onLogout={() => {
        setToken("");
        setUsername("");
        setAuthed(false);
      }}
    />
  );
}

function AuthScreen({ mode, setMode, error, setError, onAuthed }) {
  return (
    <div className="auth-page">
      <div className="card auth-card">
        <div className="brand">
          <span className="brand-mark">E</span>
          <span>Expense Tracker</span>
        </div>
        <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="muted">
          {mode === "login"
            ? "Sign in to see your spending overview."
            : "Start tracking expenses and budgets in seconds."}
        </p>
        {error && <p className="error">{error}</p>}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            const username = e.target.username.value;
            const password = e.target.password.value;
            try {
              const res =
                mode === "login"
                  ? await api.login(username, password)
                  : await api.register(username, password);
              setToken(res.token);
              setUsername(res.username);
              onAuthed();
            } catch (err) {
              setError(err.message);
            }
          }}
        >
          <label>
            Username
            <input name="username" required autoComplete="username" />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
            />
          </label>
          <button type="submit" className="full">
            {mode === "login" ? "Sign in" : "Register"}
          </button>
        </form>
        <button
          className="link"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError("");
          }}
        >
          {mode === "login" ? "Need an account? Register" : "Have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}

function Main({ onLogout }) {
  const [error, setError] = useState("");
  const [expenses, setExpenses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [summary, setSummary] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [newCategory, setNewCategory] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [exporting, setExporting] = useState(false);

  async function fetchExpenses(f) {
    const range = periodRange(f.period);
    return api.expenses({
      search: f.search.trim(),
      category: f.category,
      ...range,
    });
  }

  async function loadOverview() {
    const [cats, sum] = await Promise.all([api.categories(), api.summary()]);
    setCategories(cats);
    setSummary(sum);
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.categories(), api.summary()])
      .then(([cats, sum]) => {
        if (cancelled) return;
        setCategories(cats);
        setSummary(sum);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchExpenses(filters)
      .then((data) => {
        if (!cancelled) setExpenses(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  async function refreshAll() {
    const [data] = await Promise.all([fetchExpenses(filters), loadOverview()]);
    setExpenses(data);
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    const payload = {
      title: form.title,
      amount: form.amount,
      date: form.date,
      notes: form.notes,
      category: form.category ? Number(form.category) : null,
    };
    try {
      if (editingId) await api.updateExpense(editingId, payload);
      else await api.createExpense(payload);
      setForm(EMPTY_FORM);
      setEditingId(null);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(id) {
    setError("");
    try {
      await api.deleteExpense(id);
      if (editingId === id) {
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  }

  function edit(x) {
    setEditingId(x.id);
    setForm({
      title: x.title,
      amount: String(x.amount),
      date: x.date,
      notes: x.notes || "",
      category: x.category ? String(x.category) : "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function addCategory(e) {
    e.preventDefault();
    if (!newCategory.trim()) return;
    setError("");
    try {
      await api.createCategory(newCategory.trim());
      setNewCategory("");
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveBudget(categoryId, limit) {
    const payload = {
      category: categoryId ? Number(categoryId) : null,
      monthly_limit: limit,
    };
    const existing = (summary?.budgets || []).find(
      (b) => String(b.category ?? "") === String(categoryId)
    );
    if (existing) await api.updateBudget(existing.id, payload);
    else await api.createBudget(payload);
    await loadOverview();
  }

  async function deleteBudget(id) {
    await api.deleteBudget(id);
    await loadOverview();
  }

  async function exportCsv() {
    setExporting(true);
    setError("");
    try {
      const blob = await api.exportExpenses();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "expenses.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="wrap">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">E</span>
          <span>Expense Tracker</span>
        </div>
        <div className="user-box">
          <span className="user">{getUsername()}</span>
          <button className="link" onClick={onLogout}>Sign out</button>
        </div>
      </header>

      {error && <p className="error">{error}</p>}

      <Dashboard summary={summary} />

      <div className="layout">
        <div className="main-col">
          <ExpenseList
            expenses={expenses}
            categories={categories}
            filters={filters}
            setFilters={setFilters}
            onEdit={edit}
            onDelete={remove}
            onExport={exportCsv}
            exporting={exporting}
          />
        </div>
        <div className="side-col">
          <ExpenseForm
            form={form}
            setForm={setForm}
            editingId={editingId}
            onSubmit={submit}
            onCancel={() => {
              setEditingId(null);
              setForm(EMPTY_FORM);
            }}
            categories={categories}
            newCategory={newCategory}
            setNewCategory={setNewCategory}
            onAddCategory={addCategory}
          />
          <Budgets
            budgets={summary?.budgets || []}
            categories={categories}
            onSave={saveBudget}
            onDelete={deleteBudget}
            onError={setError}
          />
        </div>
      </div>
    </div>
  );
}
