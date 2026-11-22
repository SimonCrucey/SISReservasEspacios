import { useEffect, useState } from "react";
import { api } from "../services/api.js";
import { Tabla, Estado, useAccion } from "../components/UI.jsx";
export default function Usuarios({ user }) {
  const [items, setItems] = useState([]);
  const action = useAccion();
  async function load() {
    setItems(await api("/users"));
  }
  useEffect(() => {
    action.run(load);
  }, []);
  function op(id, path, method = "POST", body) {
    action.run(async () => {
      await api(`/users/${id}/${path}`, { method, body });
      await load();
    }, "HTTP 204: usuario actualizado.");
  }
  return (
    <>
      <h1>Administración de usuarios</h1>
      <p className="muted">
        Los cambios de rol y desactivación revocan sesiones según las reglas
        existentes.
      </p>
      {action.feedback}
      <section className="card">
        <Tabla
          rows={items}
          columns={[
            { label: "Nombre", render: (r) => r.nombre },
            { label: "Correo", render: (r) => r.email },
            {
              label: "Rol",
              render: (r) => (
                <select
                  aria-label={`Rol de ${r.nombre}`}
                  value={r.rol}
                  disabled={action.busy || r.id === user.id}
                  onChange={(e) =>
                    op(r.id, "role", "PUT", { rol: Number(e.target.value) })
                  }
                >
                  <option value="1">Administrador</option>
                  <option value="2">Estándar</option>
                </select>
              ),
            },
            {
              label: "Estado",
              render: (r) => (
                <Estado>{r.activo ? "Activo" : "Inactivo"}</Estado>
              ),
            },
            {
              label: "Acciones",
              render: (r) => (
                <div className="actions">
                  <button
                    className="small secondary"
                    disabled={action.busy || r.id === user.id}
                    onClick={() =>
                      op(r.id, r.activo ? "deactivate" : "activate")
                    }
                  >
                    {r.activo ? "Desactivar" : "Reactivar"}
                  </button>
                  <button
                    className="small secondary"
                    disabled={action.busy}
                    onClick={() =>
                      action.run(
                        () =>
                          api(`/passwords/${r.id}/force-reset`, {
                            method: "POST",
                          }),
                        "HTTP 200: recuperación iniciada por correo.",
                      )
                    }
                  >
                    Recuperación
                  </button>
                </div>
              ),
            },
          ]}
        />
      </section>
    </>
  );
}
