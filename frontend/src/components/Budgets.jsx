import { useState } from "react";
import { money } from "../format";

export default function Budgets({ budgets, categories, onSave, onDelete, onError }) {
  const [categoryId, setCategoryId] = useState("");
  const [limit, setLimit] = useState("");
  const [saving, setSaving] = useState(false);

  const existing = budgets.find((b) => String(b.category ?? "") === String(categoryId));

  async function submit(e) {
    e.preventDefault();
    if (!limit) return;
    setSaving(true);
    try {
      await onSave(categoryId, limit);
      setLimit("");
    } catch (err) {
      onError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Monthly budgets</h2>
        <span className="muted">This month</span>
      </div>

      {budgets.length === 0 ? (
        <p className="empty">No budgets set. Add one below to track your monthly limit.</p>
      ) : (
        <ul className="budgets">
          {budgets.map((b) => {
            const pct = b.monthly_limit > 0 ? (Number(b.spent) / Number(b.monthly_limit)) * 100 : 0;
            const width = Math.min(pct, 100);
            return (
              <li key={b.id} className={b.over_budget ? "over" : ""}>
                <div className="budget-row">
                  <span className="bar-name">{b.category_name}</span>
                  <span className="bar-amount">
                    {money(b.spent)} / {money(b.monthly_limit)}
                  </span>
                </div>
                <div className="bar-track">
                  <div className={`bar-fill ${b.over_budget ? "danger" : ""}`} style={{ width: `${Math.max(width, 2)}%` }} />
                </div>
                <div className="budget-meta">
                  <span>
                    {b.over_budget
                      ? `Over by ${money(Math.abs(Number(b.remaining)))}`
                      : `${money(b.remaining)} left`}
                  </span>
                  <button
                    className="link danger small"
                    onClick={() => onDelete(b.id).catch((err) => onError(err.message))}
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <form className="budget-form" onSubmit={submit}>
        <label>
          Category
          <select value={categoryId} onChange={(e) => {
            setCategoryId(e.target.value);
            const match = budgets.find((b) => String(b.category ?? "") === e.target.value);
            setLimit(match ? String(match.monthly_limit) : "");
          }}>
            <option value="">Overall</option>
            {categories.map((c) => (
              <option key={c.id} value={String(c.id)}>{c.name}</option>
            ))}
          </select>
        </label>
        <label>
          Monthly limit
          <input
            required
            type="number"
            step="0.01"
            min="0.01"
            placeholder="e.g. 250"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <button type="submit" className="secondary" disabled={saving}>
          {existing ? "Update budget" : "Set budget"}
        </button>
      </form>
    </section>
  );
}
