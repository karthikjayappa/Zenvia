import { useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "./AuthProvider.jsx";

export default function Navbar() {
  const { user, signOut } = useAuth();
  const [error, setError] = useState("");

  async function handleLogout() {
    setError("");
    try {
      await signOut();
    } catch (logoutError) {
      setError(logoutError.message);
    }
  }

  return (
    <>
      <header className="topbar">
        <span>Your wellbeing, one day at a time</span>
        <div className="account-actions">
          <span className="account-name">{user?.name}</span>
          <button className="logout-button" type="button" onClick={handleLogout}>Sign out</button>
        </div>
      </header>
      {error && <p className="error-message logout-error" role="alert">{error}</p>}
    </>
  );
}
