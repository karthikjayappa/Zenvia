import { Link } from "react-router-dom";

export default function Register() {
  return (
    <main className="auth-page">
      <section className="card auth-card">
        <Link className="brand" to="/"><span className="brand-mark">z</span><span>Zenvia</span></Link>
        <h1>Create your space</h1>
        <p className="muted">Account creation is a UI placeholder in this starter project.</p>
        <form onSubmit={(event) => event.preventDefault()}>
          <label className="field-label" htmlFor="name">Name</label>
          <input id="name" autoComplete="name" required />
          <label className="field-label" htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required />
          <label className="field-label" htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="new-password" minLength="8" required />
          <button type="submit">Create account</button>
        </form>
        <p className="muted">Already have an account? <Link to="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
