import { useState } from "react";
import { api, utc, estadosReserva, estadosPermiso } from "../services/api.js";
import { Campo, Tabla, Estado, useAccion } from "../components/UI.jsx";
export default function Reportes() {
  const [tipo, setTipo] = useState("reservas");
  const [data, setData] = useState(null);
  const action = useAccion();
  function submit(e) {
    e.preventDefault();
    const v = new FormData(e.currentTarget);
    action.run(async () => {
      setData(null);
      setData(
        await api(
          `/reportes/${tipo}?${new URLSearchParams({ inicio: utc(v.get("inicio")), fin: utc(v.get("fin")) })}`,
        ),
      );
    });
  }
  return (
    <>
      <h1>Decisiones con contexto</h1>
      <p className="muted">
        Agregados reales en SQL Server. Estándar ve sus datos; Administrador, el
        conjunto. Los filtros Inicio/Fin representan hora de República
        Dominicana (America/Santo_Domingo), con inicio incluido y fin excluido.
      </p>
      {action.feedback}
      <section className="card">
        <form onSubmit={submit}>
          <div className="form-grid">
            <Campo label="Reporte">
              <select
                value={tipo}
                onChange={(e) => {
                  setTipo(e.target.value);
                  setData(null);
                }}
              >
                <option value="reservas">Reservas por espacio</option>
                <option value="solicitudes">Solicitudes por estado</option>
              </select>
            </Campo>
            <Campo
              label="Inicio"
              name="inicio"
              type="datetime-local"
              required
            />
            <Campo label="Fin" name="fin" type="datetime-local" required />
          </div>
          <button disabled={action.busy}>Consultar reporte</button>
        </form>
      </section>
      {data && (
        <section className="card">
          <div className="section-title">
            <h2>
              {tipo === "reservas"
                ? `${data.totalReservas} reservas · ${data.totalHoras.toLocaleString("es-DO", { maximumFractionDigits: 9 })} horas`
                : `${data.total} solicitudes`}
            </h2>
            <Estado>Datos de la API</Estado>
          </div>
          <Tabla
            rows={data.grupos}
            columns={
              tipo === "reservas"
                ? [
                    { label: "Espacio", render: (r) => r.espacio },
                    {
                      label: "Estado",
                      render: (r) => estadosReserva[r.estado],
                    },
                    { label: "Reservas", render: (r) => r.reservas },
                    {
                      label: "Horas",
                      render: (r) =>
                        r.horas.toLocaleString("es-DO", {
                          maximumFractionDigits: 9,
                        }),
                    },
                  ]
                : [
                    {
                      label: "Estado",
                      render: (r) => estadosPermiso[r.estado],
                    },
                    { label: "Solicitudes", render: (r) => r.total },
                  ]
            }
          />
          <p className="muted">
            Las horas consideran solo la intersección del intervalo y excluyen
            Cancelada. Un periodo sin resultados muestra cero.
          </p>
        </section>
      )}
    </>
  );
}
