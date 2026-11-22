import { useEffect, useState } from "react";
import { api, fecha } from "../services/api.js";
import { useAccion, Estado } from "../components/UI.jsx";
export default function Notificaciones() {
  const [bandeja, setBandeja] = useState(null);
  const [correo, setCorreo] = useState(false);
  const action = useAccion();
  async function load() {
    const [b, p] = await Promise.all([
      api("/notificaciones"),
      api("/notificaciones/preferencias"),
    ]);
    setBandeja(b);
    setCorreo(p.correoHabilitado);
  }
  useEffect(() => {
    action.run(load);
  }, []);
  return (
    <>
      <h1>Tu bandeja</h1>
      <p className="muted">
        {bandeja?.noLeidas ?? "—"} notificaciones sin leer · Información de tu
        cuenta.
      </p>
      {action.feedback}
      <section className="card preference">
        <div>
          <h2>También por correo</h2>
          <p className="muted">
            Esta preferencia no desactiva los mensajes de activación ni
            recuperación.
          </p>
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={correo}
            disabled={action.busy}
            onChange={(e) => {
              const value = e.target.checked;
              setCorreo(value);
              action.run(async () => {
                try {
                  const p = await api("/notificaciones/preferencias", {
                    method: "PUT",
                    body: { correoHabilitado: value },
                  });
                  setCorreo(p.correoHabilitado);
                } catch (error) {
                  setCorreo(!value);
                  throw error;
                }
              }, "HTTP 200: preferencia guardada.");
            }}
          />
          Correo habilitado
        </label>
      </section>
      <section className="card">
        <div className="section-title">
          <h2>Notificaciones</h2>
          <button
            className="ghost"
            disabled={action.busy}
            onClick={() => action.run(load)}
          >
            Actualizar
          </button>
        </div>
        {bandeja?.notificaciones.length ? (
          bandeja.notificaciones.map((n) => (
            <article
              className={`notification ${n.leidaEn ? "read" : ""}`}
              key={n.id}
            >
              <span className="notice-dot" />
              <div>
                <h3>{n.asunto}</h3>
                <p>{n.mensaje}</p>
                <small>{fecha(n.creadaEn)}</small>
              </div>
              {n.leidaEn ? (
                <Estado>Leída</Estado>
              ) : (
                <button
                  className="small secondary"
                  disabled={action.busy}
                  onClick={() =>
                    action.run(async () => {
                      await api(`/notificaciones/${n.id}/leida`, {
                        method: "PATCH",
                      });
                      await load();
                    }, "HTTP 204: notificación marcada como leída.")
                  }
                >
                  Marcar leída
                </button>
              )}
            </article>
          ))
        ) : (
          <p className="empty">No hay notificaciones para mostrar.</p>
        )}
      </section>
    </>
  );
}
