import { useEffect, useState } from "react";
import { api, utc, fecha, estadosReserva } from "../services/api.js";
import { Campo, Tabla, Estado, useAccion } from "../components/UI.jsx";

export default function Reservas({ user }) {
  const [items, setItems] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const action = useAccion();
  const admin = user.rol === "Administrador";
  async function load() {
    const [r, e] = await Promise.all([
      api("/reservas/mine"),
      api("/reservas/espacios"),
    ]);
    setItems(r);
    setSpaces(e);
  }
  useEffect(() => {
    action.run(load);
  }, []);
  function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const v = new FormData(form);
    action.run(async () => {
      await api("/reservas", {
        method: "POST",
        body: {
          espacioId: Number(v.get("espacio")),
          fechaInicio: utc(v.get("inicio")),
          fechaFin: utc(v.get("fin")),
        },
      });
      form.reset();
      await load();
    }, "HTTP 201: reserva creada en estado Pendiente.");
  }
  function transition(id, op) {
    action.run(async () => {
      await api(`/reservas/${id}/${op}`, { method: "POST" });
      await load();
    }, "HTTP 200: estado actualizado.");
  }
  return (
    <>
      <h1>Tus reservas</h1>
      <p className="muted">
        Crea un plan, consulta su estado y gestiona los cambios.
      </p>
      {action.feedback}
      <section className="card">
        <h2>Nueva reserva</h2>
        <p className="muted">
          Horarios de República Dominicana (America/Santo_Domingo), enviados en
          UTC.
        </p>
        {!admin && (
          <p className="muted">
            Necesitas el permiso ReservarEspacios aprobado. Solicítalo en
            Permisos.
          </p>
        )}
        <form onSubmit={create}>
          <div className="form-grid">
            <Campo label="Espacio">
              <select required name="espacio" defaultValue="">
                <option value="" disabled>
                  Selecciona un espacio
                </option>
                {spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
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
          <button disabled={action.busy}>Crear reserva</button>
        </form>
      </section>
      <section className="card">
        <div className="section-title">
          <h2>Historial personal</h2>
          <button
            className="ghost"
            disabled={action.busy}
            onClick={() => action.run(load)}
          >
            Actualizar
          </button>
        </div>
        <Tabla
          rows={items}
          columns={[
            { label: "ID", render: (r) => `#${r.id}` },
            {
              label: "Espacio",
              render: (r) =>
                spaces.find((s) => s.id === r.espacioId)?.nombre ||
                `#${r.espacioId}`,
            },
            { label: "Inicio", render: (r) => fecha(r.fechaInicio) },
            { label: "Fin", render: (r) => fecha(r.fechaFin) },
            {
              label: "Estado",
              render: (r) => <Estado>{estadosReserva[r.estado]}</Estado>,
            },
            {
              label: "Acciones",
              render: (r) => (
                <div className="actions">
                  {admin && (
                    <button
                      className="small"
                      disabled={action.busy}
                      onClick={() => transition(r.id, "confirmar")}
                    >
                      Confirmar
                    </button>
                  )}
                  <button
                    className="small secondary"
                    disabled={action.busy}
                    onClick={() => transition(r.id, "cancelar")}
                  >
                    Cancelar
                  </button>
                </div>
              ),
            },
          ]}
        />
        <p className="muted">
          Las acciones inválidas se rechazan en el servidor (HTTP 409) sin
          cambiar el estado. Cancelada y Completada son terminales.
        </p>
      </section>
      {admin && (
        <section className="card">
          <h2>Confirmar por identificador</h2>
          <p className="muted">
            La API lista solo las reservas propias. Para confirmar la de otro
            usuario, usa el ID que te comunique su propietario.
          </p>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              transition(new FormData(e.currentTarget).get("id"), "confirmar");
            }}
          >
            <Campo
              label="ID de reserva"
              name="id"
              type="number"
              min="1"
              required
            />
            <button disabled={action.busy}>Confirmar reserva</button>
          </form>
        </section>
      )}
    </>
  );
}
