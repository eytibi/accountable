import { Building2, Check, Columns3, Handshake, LayoutDashboard, Users } from "lucide-react";
import { NavLink } from "react-router";

const SECTIONS = [
  { to: "/", label: "Home", title: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/organizations", label: "Orgs", title: "Organizations", icon: Building2, end: false },
  { to: "/contacts", label: "Contacts", title: "Contacts", icon: Users, end: false },
  { to: "/deals", label: "Deals", title: "Deals", icon: Handshake, end: false },
  { to: "/pipeline", label: "Pipeline", title: "Pipeline", icon: Columns3, end: false },
];

export function IconRail() {
  return (
    <nav className="rail" aria-label="Sections">
      <span className="mark" role="img" aria-label="Accountable">
        <Check size={20} strokeWidth={3.2} aria-hidden />
      </span>
      {SECTIONS.map(({ to, label, title, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          title={title}
          aria-label={title}
          className={({ isActive }) => (isActive ? "active" : undefined)}
        >
          <Icon size={20} strokeWidth={1.8} aria-hidden />
          <span aria-hidden>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
