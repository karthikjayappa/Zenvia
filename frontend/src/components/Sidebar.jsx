import { NavLink } from "react-router-dom";

const links = [
  ["Dashboard", "/"],
  ["Tasks", "/tasks"],
  ["Focus", "/focus"],
  ["Mood tracker", "/mood"],
  ["Chatbot", "/chatbot"],
  ["Progress", "/progress"],
  ["Accessibility", "/accessibility"],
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
        {links.map(([label, path]) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <p className="sidebar-note">Small steps count. Take today at your own pace.</p>
    </aside>
  );
}
