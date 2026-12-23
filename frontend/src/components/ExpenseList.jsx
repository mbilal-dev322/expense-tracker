export default function ExpenseList({
  expenses, categories, filters, setFilters, onEdit, onDelete, onExport, exporting,
}) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Expenses</h2>
        <button className="secondary small" onClick={onExport} disabled={exporting}>
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </div>

      <div className="toolbar">
        <input
          type="search"
          aria-label="Search expenses"
          placeholder="Search title or notes"
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
        />
        <select
          aria-label="Filter by category"
          value={filters.category}
          onChange={(e) => setFilters({ ...filters, category: e.target.value })}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={String(c.id)}>{c.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter by period"
          value={filters.period}
          onChange={(e) => setFilters({ ...filters, period: e.target.value })}
        >
          <option value="all">All time</option>
          <option value="this-month">This month</option>
          <option value="last-month">Last month</option>
        </select>
      </div>

      {expenses.length === 0 ? (
        <p className="empty">No expenses match these filters.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Title</th>
                <th>Category</th>
                <th className="num">Amount</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((x) => (
                <tr key={x.id}>
                  <td className="nowrap">{x.date}</td>
                  <td>
                    <span className="title">{x.title}</span>
                    {x.notes && <span className="notes">{x.notes}</span>}
                  </td>
                  <td>
                    <span className="pill">{x.category_name || "Uncategorized"}</span>
                  </td>
                  <td className="num nowrap">{x.amount}</td>
                  <td className="actions">
                    <button className="link" onClick={() => onEdit(x)}>Edit</button>
                    <button className="link danger" onClick={() => onDelete(x.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
