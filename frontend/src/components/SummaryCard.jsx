import { Link } from "react-router-dom";

export default function SummaryCard({ label, value, detail, to, linkLabel }) {
  return (
    <article className="summary-card">
      <p className="summary-label">{label}</p>
      <p className="summary-value">{value}</p>
      <p className="summary-detail">{detail}</p>
      <Link className="text-link" to={to}>{linkLabel} <span aria-hidden="true">→</span></Link>
    </article>
  );
}
