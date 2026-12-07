import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthProvider.jsx";

export default function LogoutButton({ className = "" }) {
  const { signOut, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");

  async function handleSignOut() {
    setError("");
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (logoutError) {
      if (logoutError.status === 401) {
        await refreshUser();
        return;
      }
      setError(logoutError.message);
    }
  }

  return (
    <div className="logout-control">
      <button
        className={className}
        type="button"
        onClick={handleSignOut}
        aria-label="Sign out"
      >
        Sign out
      </button>
      {error && <span className="error-message" role="alert">{error}</span>}
    </div>
  );
}
