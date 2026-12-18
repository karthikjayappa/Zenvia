import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import AppLayout from "./components/AppLayout.jsx";
import { AccessibilityProvider } from "./components/AccessibilityProvider.jsx";
import { AuthProvider, useAuth } from "./components/AuthProvider.jsx";
import Chatbot from "./pages/Chatbot.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Focus from "./pages/Focus.jsx";
import Login from "./pages/Login.jsx";
import MoodTracker from "./pages/MoodTracker.jsx";
import Progress from "./pages/Progress.jsx";
import Register from "./pages/Register.jsx";
import Tasks from "./pages/Tasks.jsx";
import Settings from "./pages/Settings.jsx";
import { ThemeProvider } from "./components/ThemeProvider.jsx";

const StudyReader = lazy(() => import("./pages/StudyReader.jsx"));

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AuthenticatedRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

function AuthenticatedRoutes() {
  const { user } = useAuth();
  return (
    <AccessibilityProvider user={user}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="tasks" element={<Tasks />} />
            <Route path="focus" element={<Focus />} />
            <Route path="mood" element={<MoodTracker />} />
            <Route path="chatbot" element={<Chatbot />} />
            <Route
              path="study-reader"
              element={
                <Suspense fallback={<p role="status">Opening Study Reader…</p>}>
                  <StudyReader />
                </Suspense>
              }
            />
            <Route
              path="accessibility"
              element={<Navigate to="/study-reader" replace />}
            />
            <Route path="progress" element={<Progress />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AccessibilityProvider>
  );
}

function RequireAuth() {
  const { user, loading, authError, refreshUser } = useAuth();
  if (loading) return <p className="auth-loading">Checking your sign-in…</p>;
  if (authError) {
    return (
      <main className="auth-page">
        <section className="card auth-card">
          <p className="error-message" role="alert">{authError}</p>
          <button type="button" onClick={refreshUser}>Try again</button>
        </section>
      </main>
    );
  }
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

function GuestOnly() {
  const { user, loading, authError } = useAuth();
  if (loading) return <p className="auth-loading">Checking your sign-in…</p>;
  if (authError) return <Outlet />;
  return user ? <Navigate to="/" replace /> : <Outlet />;
}
