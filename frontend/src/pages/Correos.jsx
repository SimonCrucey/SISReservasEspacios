import { useEffect, useState } from "react";
import { api, fecha } from "../services/api.js";
import { Tabla, Estado, useAccion } from "../components/UI.jsx";
export default function Correos() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState("");
  const action = useAccion();
  async function load() {
    setData(await api(`/correos?pagina=${page}`));
  }
  useEffect(() => {
    action.run(load);
  }, [page]);
  return (
    <>
      <h1>Correo, con seguimiento</h1>
      <p className="muted">
        Cola administrativa. Sin cuerpos, tokens ni códigos de recuperación.
      </p>
      {action.feedback}
      <section className="card">
        <div className="section-title">
          <h2>{data?.total ?? "—"} mensajes</h2>
          <select
            aria-label="Filtrar correos"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Todos en esta página</option>
            <option value="1">Pendientes</option>
            <option value="2">Enviados</option>
            <option value="3">Fallidos</option>
          </select>
        </div>
        <Tabla
          rows={(data?.correos || []).filter(
            (c) => !filter || String(c.estado) === filter,
          )}
          columns={[
            { label: "Destinatario", render: (r) => r.destinatario },
            {
              label: "Estado",
              render: (r) => (
                <Estado>
                  {{ 1: "Pendiente", 2: "Enviado", 3: "Fallido" }[r.estado]}
                </Estado>
              ),
            },
            { label: "Intentos", render: (r) => r.intentos },
            { label: "Creado", render: (r) => fecha(r.creadoEn) },
            { label: "Enviado", render: (r) => fecha(r.enviadoEn) },
            {
              label: "Último intento",
              render: (r) => fecha(r.ultimoIntentoEn),
            },
            { label: "Error sanitizado", render: (r) => r.ultimoError || "—" },
          ]}
        />
        <div className="actions">
          <button
            className="secondary"
            disabled={page === 1 || action.busy}
            onClick={() => setPage(page - 1)}
          >
            Anterior
          </button>
          <span>Página {page}</span>
          <button
            className="secondary"
            disabled={!data || page * 100 >= data.total || action.busy}
            onClick={() => setPage(page + 1)}
          >
            Siguiente
          </button>
          <button
            className="ghost"
            disabled={action.busy}
            onClick={() => action.run(load)}
          >
            Actualizar
          </button>
        </div>
      </section>
    </>
  );
}
