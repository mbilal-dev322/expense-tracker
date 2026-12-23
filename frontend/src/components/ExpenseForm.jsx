export default function ExpenseForm({
  form, setForm, editingId, onSubmit, onCancel,
  categories, newCategory, setNewCategory, onAddCategory,
}) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>{editingId ? "Edit expense" : "Add expense"}</h2>
        <span className="muted">Quick entry</span>
      </div>
      <form className="expense-form" onSubmit={onSubmit}>
        <label className="wide">
          Title
          <input
            required
            placeholder="e.g. Lunch with team"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </label>
        <label>
          Amount
          <input
            required
            type="number"
            step="0.01"
            min="0.01"
            placeholder="0.00"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
        </label>
        <label>
          Date
          <input
            required
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
        </label>
        <label>
          Category
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          >
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label>
          Notes
          <input
            placeholder="Optional"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </label>
        <div className="form-actions wide">
          <button type="submit">{editingId ? "Save changes" : "Add expense"}</button>
          {editingId && (
            <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
          )}
        </div>
      </form>
      <form className="cat-form" onSubmit={onAddCategory}>
        <input
          placeholder="New category name"
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
        />
        <button type="submit" className="secondary">Add category</button>
      </form>
    </section>
  );
}
