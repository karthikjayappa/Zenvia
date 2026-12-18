import { useAuth } from "./AuthProvider.jsx";
import LogoutButton from "./LogoutButton.jsx";
import { useTheme } from "./ThemeProvider.jsx";

export default function Navbar() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const initials = user?.name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="topbar">
      <span className="topbar-message">Your wellbeing, one day at a time</span>
      <div className="account-actions">
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
        >
          <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
          <span>{theme === "dark" ? "Light" : "Dark"}</span>
        </button>
        <span className="account-avatar" aria-hidden="true">{initials}</span>
        <span className="account-name">{user?.name}</span>
        <LogoutButton className="logout-button" />
      </div>
    </header>
  );
}
