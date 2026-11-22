import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, fecha, estadosReserva } from "../services/api.js";
import { Tabla, Estado, useAccion } from "../components/UI.jsx";

export default function Dashboard({ user }) {
  const [data, setData] = useState(null);
  const action = useAccion();
  useEffect(() => {
    action.run(async () => {
      const [reservas, solicitudes, bandeja] = await Promise.all([
        api("/reservas/mine"),
        api("/permission-requests/mine"),
        api("/notificaciones"),
      ]);
      setData({ reservas, solicitudes, bandeja });
    });
  }, []);
  return (
    <>
      <div className="welcome">
        <div>
          <p className="eyebrow">TODO LISTO PARA TU PRÓXIMO PLAN</p>
          <h1>
            Hola, {user.nombre.split(" ")[0]}
            <span className="accent">.</span>
          </h1>
          <p className="muted">
            Este es el pulso de tus espacios. ¿Qué organizamos hoy?
          </p>
          <Link className="button" to="/reservas">
            ＋ Nueva reserva
          </Link>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-court">
            <i />
            <i />
            <i />
          </div>
          <span>ESPACIO PARA TUS IDEAS</span>
        </div>
      </div>
      {action.feedback}
      <div className="stats">
        {[
          ["Tus reservas", data?.reservas.length, "◷", "/reservas"],
          ["Tus solicitudes", data?.solicitudes.length, "◇", "/permisos"],
          ["Sin leer", data?.bandeja.noLeidas, "◉", "/notificaciones"],
        ].map(([label, value, icon, path]) => (
          <Link className="stat" to={path} key={label}>
            <span className="stat-icon">{icon}</span>
            <small>{label}</small>
            <strong>{value ?? "—"}</strong>
            <span className="stat-link">Ver detalle ↗</span>
          </Link>
        ))}
      </div>
      <section className="card">
        <div className="section-title">
          <div>
            <p className="eyebrow">TU AGENDA</p>
            <h2>Reservas recientes</h2>
          </div>
          <Link to="/reservas">Ver todas →</Link>
        </div>
        {action.busy ? (
          <p role="status">Cargando tu información…</p>
        ) : (
          <Tabla
            rows={data?.reservas.slice(-5).reverse() || []}
            columns={[
              { label: "Reserva", render: (r) => `#${r.id}` },
              { label: "Espacio", render: (r) => `#${r.espacioId}` },
              { label: "Inicio", render: (r) => fecha(r.fechaInicio) },
              {
                label: "Estado",
                render: (r) => <Estado>{estadosReserva[r.estado]}</Estado>,
              },
            ]}
            empty="Tu agenda está libre. Explora los espacios y crea tu primera reserva."
          />
        )}
      </section>
      <div className="quick-grid">
        <Link className="card quick" to="/espacios">
          <span>▦</span>
          <h3>Encuentra tu espacio</h3>
          <p>Consulta horarios y planifica al aire libre.</p>
          <b>Explorar →</b>
        </Link>
        <Link className="card quick" to="/documentos">
          <span>▤</span>
          <h3>Todo a mano</h3>
          <p>Tus documentos, organizados y protegidos.</p>
          <b>Abrir documentos →</b>
        </Link>
      </div>
    </>
  );
}
