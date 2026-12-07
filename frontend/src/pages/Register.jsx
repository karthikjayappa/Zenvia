import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { register } from "../services/api.js";

export default function Register() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await register(name.trim(), email.trim(), password);
      navigate("/login", {
        replace: true,
        state: { notice: data.message || "Account created successfully. Please sign in." },
      });
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="card auth-card">
        <Link className="brand" to="/"><span className="brand-mark">z</span><span>Zenvia</span></Link>
        <h1>Create your space</h1>
        <form onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="name">Name</label>
          <input id="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required />
          <label className="field-label" htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required />
          <label className="field-label" htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={128} required />
          {error && <p className="error-message" role="alert">{error}</p>}
          <button type="submit" disabled={submitting}>{submitting ? "Creating account…" : "Create account"}</button>
        </form>
        <p className="muted">Already have an account? <Link to="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
