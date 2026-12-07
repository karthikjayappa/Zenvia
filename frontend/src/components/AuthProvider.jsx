import { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as api from "../services/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  const refreshUser = useCallback(async () => {
    setLoading(true);
    setAuthError("");
    try {
      const data = await api.getCurrentUser();
      setUser(data.user);
    } catch (error) {
      setUser(null);
      if (error.status !== 401) setAuthError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const signIn = async (email, password) => {
    const data = await api.login(email, password);
    setUser(data.user);
    setAuthError("");
  };

  const signOut = async () => {
    await api.logout();
    setUser(null);
    setAuthError("");
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, authError, refreshUser, signIn, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
