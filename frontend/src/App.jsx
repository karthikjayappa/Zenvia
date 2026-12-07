import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "./components/AppLayout.jsx";
import Accessibility from "./pages/Accessibility.jsx";
import Chatbot from "./pages/Chatbot.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Focus from "./pages/Focus.jsx";
import Login from "./pages/Login.jsx";
import MoodTracker from "./pages/MoodTracker.jsx";
import Progress from "./pages/Progress.jsx";
import Register from "./pages/Register.jsx";
import Tasks from "./pages/Tasks.jsx";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="focus" element={<Focus />} />
          <Route path="mood" element={<MoodTracker />} />
          <Route path="chatbot" element={<Chatbot />} />
          <Route path="accessibility" element={<Accessibility />} />
          <Route path="progress" element={<Progress />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
