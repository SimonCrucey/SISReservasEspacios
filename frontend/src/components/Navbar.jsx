import { Link } from "react-router-dom";
export default function Navbar({ user, logout }) {
  return (
    <header className="topbar">
      <span className="top-caption">Un lugar para cada plan.</span>
      <div className="top-user">
        <Link to="/notificaciones" aria-label="Abrir notificaciones">
          ◉
        </Link>
        <span className="avatar">{user.nombre?.slice(0, 1).toUpperCase()}</span>
        <div>
          <strong>{user.nombre}</strong>
          <small>{user.rol === "Estandar" ? "Estándar" : user.rol}</small>
        </div>
        <button className="ghost" onClick={logout}>
          Salir
        </button>
      </div>
    </header>
  );
}
