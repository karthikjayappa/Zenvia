import { useAuth } from "./AuthProvider.jsx";
import LogoutButton from "./LogoutButton.jsx";

export default function Navbar() {
  const { user } = useAuth();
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
        <span className="account-avatar" aria-hidden="true">{initials}</span>
        <span className="account-name">{user?.name}</span>
        <LogoutButton className="logout-button" />
      </div>
    </header>
  );
}
