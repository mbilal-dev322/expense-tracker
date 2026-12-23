import { money } from "../format";

function delta(current, previous) {
  const cur = Number(current || 0);
  const prev = Number(previous || 0);
  if (prev === 0) return cur === 0 ? "0%" : "new";
  const pct = ((cur - prev) / prev) * 100;
  return `${pct > 0 ? "+" : ""}${pct.toFixed(0)}%`;
}

export default function Dashboard({ summary }) {
  if (!summary) return null;
  const deltaText = delta(summary.this_month, summary.last_month);
  const trend = summary.trend || [];
  const maxTrend = Math.max(...trend.map((t) => Number(t.total)), 1);
  const total = Number(summary.total || 0);
  const byCategory = summary.by_category || [];

  return (
    <>
      <section className="stats">
        <article className="stat">
          <p className="stat-label">Spent this month</p>
          <p className="stat-value">{money(summary.this_month)}</p>
          <p className="stat-sub">Last month {money(summary.last_month)}</p>
        </article>
        <article className="stat">
          <p className="stat-label">Month-over-month</p>
          <p className={`stat-value ${deltaText.startsWith("+") ? "up" : deltaText.startsWith("-") ? "down" : ""}`}>
            {deltaText}
          </p>
          <p className="stat-sub">Compared with last month</p>
        </article>
        <article className="stat">
          <p className="stat-label">All-time spending</p>
          <p className="stat-value">{money(total)}</p>
          <p className="stat-sub">{summary.count} expense{summary.count === 1 ? "" : "s"}</p>
        </article>
        <article className="stat">
          <p className="stat-label">Top category</p>
          <p className="stat-value small">{byCategory[0] ? byCategory[0].name : "—"}</p>
          <p className="stat-sub">
            {byCategory[0] ? money(byCategory[0].total) : "No expenses yet"}
          </p>
        </article>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h2>6-month trend</h2>
            <span className="muted">Last 6 months</span>
          </div>
          <div className="chart" role="img" aria-label="Monthly spending for the last six months">
            {trend.map((item) => {
              const h = Math.max(4, (Number(item.total) / maxTrend) * 100);
              const isCurrent = item === trend[trend.length - 1];
              return (
                <div className="chart-col" key={item.month}>
                  <span className="chart-val">{Number(item.total) > 0 ? money(item.total) : ""}</span>
                  <div className="chart-track">
                    <div
                      className={`chart-bar ${isCurrent ? "current" : ""}`}
                      style={{ height: `${h}%` }}
                      title={`${item.month}: ${money(item.total)}`}
                    />
                  </div>
                  <span className="chart-label">{item.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>By category</h2>
            <span className="muted">All time</span>
          </div>
          {byCategory.length === 0 ? (
            <p className="empty">No spending yet.</p>
          ) : (
            <ul className="bars">
              {byCategory.map((c) => {
                const pct = total > 0 ? (Number(c.total) / total) * 100 : 0;
                return (
                  <li key={c.name}>
                    <div className="bar-row">
                      <span className="bar-name">{c.name}</span>
                      <span className="bar-amount">
                        {money(c.total)} <small>{pct.toFixed(0)}%</small>
                      </span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${Math.max(pct, 2)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
