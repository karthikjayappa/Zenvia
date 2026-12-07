import { Link } from "react-router-dom";

export default function DashboardCard({ title, detail, to, label }) {
  return (
    <article className="card">
      <h3>{title}</h3>
      <p>{detail}</p>
      <Link className="text-link" to={to}>{label} →</Link>
    </article>
  );
}
