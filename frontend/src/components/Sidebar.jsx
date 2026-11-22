import { Link, NavLink } from "react-router-dom";
const links = [
  ["/", "◫", "Resumen"],
  ["/espacios", "▦", "Espacios"],
  ["/reservas", "◷", "Reservas"],
  ["/permisos", "◇", "Permisos"],
  ["/notificaciones", "◉", "Notificaciones"],
  ["/reportes", "▥", "Reportes"],
  ["/documentos", "▤", "Documentos"],
  ["/cuenta", "◎", "Mi cuenta"],
];
export default function Sidebar({ user }) {
  const all =
    user.rol === "Administrador"
      ? [
          ...links,
          ["/usuarios", "♙", "Usuarios"],
          ["/correos", "✉", "Cola de correo"],
        ]
      : links;
  return (
    <aside className="sidebar">
      <Link className="brand" to="/">
        S<span>R</span>
        <small>
          SISReservas<span>GESTIÓN DE ESPACIOS</span>
        </small>
      </Link>
      <p className="nav-label">TU ESPACIO DE TRABAJO</p>
      <nav>
        {all.map(([to, icon, label]) => (
          <NavLink end={to === "/"} key={to} to={to}>
            <span aria-hidden="true">{icon}</span>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-note">
        <span className="live-dot" /> Entorno local
        <p>Reservar. Organizar. Compartir.</p>
      </div>
    </aside>
  );
}
