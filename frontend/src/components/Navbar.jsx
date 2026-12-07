import { NavLink } from "react-router-dom";

export default function Navbar() {
  return (
    <header className="topbar">
      <span>Your wellbeing, one day at a time</span>
      <NavLink to="/login" className="text-link">Sign in</NavLink>
    </header>
  );
}
