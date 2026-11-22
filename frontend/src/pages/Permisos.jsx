import { useEffect, useState } from "react";
import { api, fecha, permisos, estadosPermiso } from "../services/api.js";
import { Campo, Tabla, Estado, useAccion } from "../components/UI.jsx";

export default function Permisos({ user }) {
  const [mine, setMine] = useState([]);
  const [pending, setPending] = useState([]);
  const [motivo, setMotivo] = useState("");
  const action = useAccion();
  const admin = user.rol === "Administrador";
  async function load() {
    setMine(await api("/permission-requests/mine"));
    if (admin) setPending(await api("/permission-requests/pending"));
  }
  useEffect(() => {
    action.run(load);
  }, []);
  function resolve(id, approve) {
    action.run(async () => {
      if (!approve && !motivo.trim())
        throw new Error("Escribe el motivo de rechazo.");
      await api(
        `/permission-requests/${id}/${approve ? "approve" : "reject"}`,
        {
          method: "POST",
          body: approve ? undefined : { motivoRechazo: motivo },
        },
      );
      await load();
    }, "HTTP 200: solicitud resuelta.");
  }
  const cols = [
    { label: "Permiso", render: (r) => permisos[r.permiso] || r.permiso },
    {
      label: "Estado",
      render: (r) => <Estado>{estadosPermiso[r.estado]}</Estado>,
    },
    { label: "Fecha", render: (r) => fecha(r.creadaEn) },
    { label: "Motivo", render: (r) => r.motivoRechazo || "—" },
  ];
  return (
    <>
      <h1>Permisos para avanzar</h1>
      <p className="muted">Solicita acceso y sigue cada resolución.</p>
      {action.feedback}
      {!admin && (
        <section className="card">
          <h2>Nueva solicitud</h2>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              const permiso = Number(
                new FormData(e.currentTarget).get("permiso"),
              );
              action.run(async () => {
                await api("/permission-requests", {
                  method: "POST",
                  body: { permiso },
                });
                await load();
              }, "HTTP 201: solicitud enviada al Administrador.");
            }}
          >
            <Campo label="Permiso">
              <select name="permiso">
                {Object.entries(permisos).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Campo>
            <button disabled={action.busy}>Solicitar permiso</button>
          </form>
        </section>
      )}
      {admin && (
        <section className="card">
          <h2>Por resolver</h2>
          <Campo
            label="Motivo para rechazar"
            value={motivo}
            maxLength={500}
            onChange={(e) => setMotivo(e.target.value)}
          />
          <Tabla
            rows={pending}
            columns={[
              { label: "Solicitante", render: (r) => r.solicitanteNombre },
              ...cols,
              {
                label: "Acciones",
                render: (r) => (
                  <div className="actions">
                    <button
                      className="small"
                      disabled={action.busy}
                      onClick={() => resolve(r.id, true)}
                    >
                      Aprobar
                    </button>
                    <button
                      className="small secondary"
                      disabled={action.busy}
                      onClick={() => resolve(r.id, false)}
                    >
                      Rechazar
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </section>
      )}
      <section className="card">
        <div className="section-title">
          <h2>Mis solicitudes</h2>
          <button
            className="ghost"
            disabled={action.busy}
            onClick={() => action.run(load)}
          >
            Actualizar
          </button>
        </div>
        <Tabla rows={mine} columns={cols} />
      </section>
    </>
  );
}
