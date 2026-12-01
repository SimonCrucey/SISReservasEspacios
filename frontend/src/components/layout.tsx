import { BRAND } from "../lib/brand";
import { useEffect, useState, type ReactNode } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  LayoutDashboard,
  Building2,
  CalendarDays,
  ShieldCheck,
  FolderOpen,
  Users,
  Bell,
  BarChart3,
  ScrollText,
  Mail,
  Settings2,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Command,
  Sun,
  Moon,
  Monitor,
  Menu,
  ArrowUpRight,
} from "lucide-react";
import { useAuth } from "../app/auth";
import { useTheme, type Theme } from "../app/theme";
import { useApiQuery } from "../app/queries";
import type { Inbox } from "../lib/types";
import { Button, Dialog, IconButton, SearchField, useAction, cx } from "./ui";
export const navigation = [
  { path: "/", label: "Resumen", icon: LayoutDashboard, group: "GENERAL" },
  {
    path: "/espacios",
    label: "Espacios y recursos",
    icon: Building2,
    group: "GENERAL",
  },
  {
    path: "/reservas",
    label: "Reservas",
    icon: CalendarDays,
    group: "GENERAL",
  },
  {
    path: "/documentos",
    label: "Documentos",
    icon: FolderOpen,
    group: "GENERAL",
  },
  {
    path: "/permisos",
    label: "Permisos",
    icon: ShieldCheck,
    group: "OPERACIONES",
  },
  {
    path: "/notificaciones",
    label: "Notificaciones",
    icon: Bell,
    group: "OPERACIONES",
  },
  {
    path: "/reportes",
    label: "Reportes",
    icon: BarChart3,
    group: "OPERACIONES",
  },
  {
    path: "/usuarios",
    label: "Usuarios",
    icon: Users,
    group: "ADMINISTRACIÓN",
  },
  {
    path: "/auditoria",
    label: "Auditoría",
    icon: ScrollText,
    group: "ADMINISTRACIÓN",
    admin: true,
  },
  {
    path: "/correos",
    label: "Cola de correos",
    icon: Mail,
    group: "ADMINISTRACIÓN",
    admin: true,
  },
  {
    path: "/cuenta",
    label: "Mi cuenta",
    icon: Settings2,
    group: "PREFERENCIAS",
  },
];
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="brand" aria-label={`${BRAND.name}, inicio`}>
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none">
          <path d="M9 31V9h7l8 13V9h7v22h-7L16 18v13z" fill="currentColor" />
          <path d="M31 9h4v4h-4z" fill="#60a5fa" />
        </svg>
      </span>
      {!compact && (
        <span>
          <strong>{BRAND.name}</strong>
          <small>{BRAND.subtitle}</small>
        </span>
      )}
    </Link>
  );
}
export function ThemeSelect() {
  const { theme, setTheme } = useTheme();
  const Icon = theme === "light" ? Sun : theme === "system" ? Monitor : Moon;
  return (
    <div className="theme-select">
      <Icon size={17} aria-hidden="true" />
      <select
        aria-label="Tema"
        value={theme}
        onChange={(e) => setTheme(e.target.value as Theme)}
      >
        <option value="dark">Oscuro</option>
        <option value="light">Claro</option>
        <option value="system">Sistema</option>
      </select>
    </div>
  );
}
export default function Layout() {
  const { user, logout } = useAuth();
  const action = useAction();
  const [compact, setCompact] = useState(false);
  const [menu, setMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const loc = useLocation();
  const navigate = useNavigate();
  const inbox = useApiQuery<Inbox>(["inbox"], "/notificaciones", {
    refetchInterval: 60000,
  });
  const links = navigation.filter(
    (x) => !x.admin || user?.rol === "Administrador",
  );
  const current = links.find((x) => x.path === loc.pathname);
  useEffect(() => {
    setMenu(false);
    setSearchOpen(false);
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const nav = (small = false) => (
    <nav aria-label="Navegación principal">
      {links.map((item, i) => {
        const Icon = item.icon;
        return (
          <div key={item.path}>
            {(i === 0 || links[i - 1].group !== item.group) && (
              <p className="nav-group">
                {item.group === "ADMINISTRACIÓN" &&
                user?.rol !== "Administrador"
                  ? "DIRECTORIO"
                  : item.group}
              </p>
            )}
            <NavLink
              to={item.path}
              end={item.path === "/"}
              title={small ? item.label : undefined}
              className={({ isActive }) => cx("nav-link", isActive && "active")}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{item.label}</span>
              {item.path === "/notificaciones" && !!inbox.data?.noLeidas && (
                <b className="nav-count">{inbox.data.noLeidas}</b>
              )}
            </NavLink>
          </div>
        );
      })}
    </nav>
  );
  return (
    <div className={cx("app-layout", compact && "sidebar-compact")}>
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Brand compact={compact} />
        </div>
        {nav(compact)}
        <div className="sidebar-bottom">
          <div className="workspace-note">
            <span className="live-dot" />
            <div>
              Tu espacio de trabajo<small>Organiza lo que sigue.</small>
            </div>
          </div>
          <Link to="/cuenta" className="profile">
            <span className="avatar">
              {user?.nombre
                .split(" ")
                .slice(0, 2)
                .map((x) => x[0])
                .join("")}
            </span>
            <div>
              <strong>{user?.nombre}</strong>
              <small>
                {user?.rol === "Administrador"
                  ? "Administrador"
                  : "Usuario estándar"}
              </small>
            </div>
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <span className="desktop-only">
              <IconButton
                label={compact ? "Expandir menú" : "Contraer menú"}
                onClick={() => setCompact((v) => !v)}
              >
                {compact ? (
                  <PanelLeftOpen size={20} />
                ) : (
                  <PanelLeftClose size={20} />
                )}
              </IconButton>
            </span>
            <span className="mobile-only">
              <IconButton label="Abrir menú" onClick={() => setMenu(true)}>
                <Menu size={21} />
              </IconButton>
            </span>
            <span className="breadcrumb">
              Espacio de trabajo <span>/</span>
              <strong>{current?.label || "Página"}</strong>
            </span>
          </div>
          <div className="topbar-right">
            <button
              className="command-trigger"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={16} />
              <span>Buscar sección</span>
              <kbd>⌘ K</kbd>
            </button>
            <ThemeSelect />
            <Link
              className="icon-button notification-trigger"
              aria-label={`Notificaciones${inbox.data ? `: ${inbox.data.noLeidas} sin leer` : ""}`}
              to="/notificaciones"
            >
              <Bell size={20} />
              {!!inbox.data?.noLeidas && <i />}
            </Link>
            <span className="topbar-divider" />
            <IconButton
              label="Cerrar sesión"
              disabled={action.busy}
              onClick={() => void action.run(logout)}
            >
              <LogOut size={19} />
            </IconButton>
          </div>
        </header>
        <main id="contenido" tabIndex={-1}>
          {action.feedback}
          <Outlet />
        </main>
        <footer className="app-footer">
          <span>{BRAND.name}</span>
          <span>Horarios del recinto · Santo Domingo (UTC−4)</span>
        </footer>
      </div>
      <Dialog
        open={menu}
        onClose={() => setMenu(false)}
        title="Tu espacio"
        className="navigation-dialog"
      >
        {nav()}
      </Dialog>
      <Dialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="¿A dónde quieres ir?"
        description="Encuentra una sección de tu espacio de trabajo."
      >
        <SearchField
          label="Buscar sección"
          placeholder="Escribe una sección…"
          value={search}
          onChange={setSearch}
        />
        <div className="command-results">
          {links
            .filter((x) =>
              x.label
                .toLocaleLowerCase("es")
                .includes(search.toLocaleLowerCase("es")),
            )
            .map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  onClick={() => {
                    navigate(item.path);
                    setSearchOpen(false);
                    setSearch("");
                  }}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                  <ArrowUpRight size={15} />
                </button>
              );
            })}
        </div>
      </Dialog>
    </div>
  );
}
