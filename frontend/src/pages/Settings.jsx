import PageHeader from "../components/PageHeader.jsx";
import { useAuth } from "../components/AuthProvider.jsx";
import { useTheme } from "../components/ThemeProvider.jsx";
import LogoutButton from "../components/LogoutButton.jsx";

export default function Settings() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();

  return (
    <div className="settings-page">
      <PageHeader
        eyebrow="PREFERENCES"
        title="Settings"
        description="Manage your Zenvia appearance and account."
      />

      <section className="settings-grid">
        <article className="card settings-card">
          <p className="eyebrow">PROFILE</p>
          <h2>{user?.name || "Student"}</h2>
          <p className="settings-detail">{user?.email}</p>
        </article>

        <article className="card settings-card">
          <p className="eyebrow">APPEARANCE</p>
          <h2>Theme</h2>
          <p className="settings-detail">Choose the look that feels most comfortable.</p>
          <div className="theme-choice-grid" role="radiogroup" aria-label="Theme">
            <button
              type="button"
              role="radio"
              aria-checked={theme === "light"}
              className={`theme-choice${theme === "light" ? " selected" : ""}`}
              onClick={() => setTheme("light")}
            >
              <span className="theme-preview theme-preview-light" aria-hidden="true">
                <span />
                <span />
              </span>
              <strong>Light</strong>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={theme === "dark"}
              className={`theme-choice${theme === "dark" ? " selected" : ""}`}
              onClick={() => setTheme("dark")}
            >
              <span className="theme-preview theme-preview-dark" aria-hidden="true">
                <span />
                <span />
              </span>
              <strong>Dark</strong>
            </button>
          </div>
        </article>

        <article className="card settings-card">
          <p className="eyebrow">ACCOUNT</p>
          <h2>Sign out</h2>
          <p className="settings-detail">End your current Zenvia session on this device.</p>
          <LogoutButton className="settings-logout" />
        </article>
      </section>
    </div>
  );
}
