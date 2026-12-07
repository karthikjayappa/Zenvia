import { Link } from "react-router-dom";

export default function Login() {
  return (
    <main className="auth-page">
      <section className="card auth-card">
        <Link className="brand" to="/"><span className="brand-mark">z</span><span>Zenvia</span></Link>
        <h1>Welcome back</h1>
        <p className="muted">Sign-in is a UI placeholder in this starter project.</p>
        <form onSubmit={(event) => event.preventDefault()}>
          <label className="field-label" htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required />
          <label className="field-label" htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" required />
          <button type="submit">Sign in</button>
        </form>
        <p className="muted">New to Zenvia? <Link to="/register">Create an account</Link></p>
      </section>
    </main>
  );
}
