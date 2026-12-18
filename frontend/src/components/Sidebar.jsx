import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  CheckSquare,
  House,
  MessageCircle,
  Settings,
  Smile,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import LogoutButton from "./LogoutButton.jsx";

const links = [
  ["Dashboard", "/", House],
  ["Mood Tracker", "/mood", Smile],
  ["Chatbot", "/chatbot", MessageCircle],
  ["Study Assistant", "/tasks", CheckSquare],
  ["Study Reader", "/study-reader", BookOpen],
  ["Progress", "/progress", ChartNoAxesColumnIncreasing],
  ["Settings", "/settings", Settings],
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <NavLink className="brand" to="/" aria-label="Zenvia home">
        <span className="brand-mark">z</span>
        <span>Zenvia</span>
      </NavLink>
      <p className="nav-caption">YOUR SPACE</p>
      <nav aria-label="Main navigation">
        {links.map(([label, path, Icon]) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
          >
            <Icon className="nav-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-footer">
        <p className="sidebar-note">Small steps count. Take today at your own pace.</p>
        <LogoutButton className="sidebar-logout" />
      </div>
    </aside>
  );
}
