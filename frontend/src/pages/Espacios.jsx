import { useEffect, useState } from "react";
import { api, utc } from "../services/api.js";
import { Campo, Estado, useAccion } from "../components/UI.jsx";

export default function Espacios({ user }) {
  const admin = user.rol === "Administrador";
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState("");
  const [result, setResult] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [datos, setDatos] = useState({ nombre: "", tipo: "1" });
  const action = useAccion();
  const elegido = items.find((e) => String(e.id) === selected);
  async function load() {
    const espacios = await api(admin ? "/espacios" : "/reservas/espacios");
    setItems(espacios.map((e) => ({ ...e, activo: e.activo ?? true })));
  }
  useEffect(() => {
    action.run(load);
  }, []);
  function openForm(espacio = null) {
    setEditingId(espacio?.id ?? null);
    setDatos({
      nombre: espacio?.nombre ?? "",
      tipo: String(espacio?.tipo ?? 1),
    });
    setFormOpen(true);
  }
  function save(e) {
    e.preventDefault();
    action.run(
      async () => {
        if (!datos.nombre.trim())
          throw new Error("Escribe un nombre para el espacio.");
        await api(editingId === null ? "/espacios" : `/espacios/${editingId}`, {
          method: editingId === null ? "POST" : "PUT",
          body: { nombre: datos.nombre.trim(), tipo: Number(datos.tipo) },
        });
        setFormOpen(false);
        setResult(null);
        await load();
      },
      editingId === null
        ? "HTTP 201: espacio creado y activo."
        : "HTTP 200: espacio actualizado.",
    );
  }
  function toggle(espacio) {
    if (
      !window.confirm(
        `¿${espacio.activo ? "Desactivar" : "Activar"} ${espacio.nombre}? Las reservas históricas se conservan.`,
      )
    )
      return;
    action.run(
      async () => {
        await api(`/espacios/${espacio.id}/estado`, {
          method: "PATCH",
          body: { activo: !espacio.activo },
        });
        setResult(null);
        await load();
      },
      `HTTP 200: espacio ${espacio.activo ? "desactivado" : "activado"}.`,
    );
  }
  function check(e, clima = false) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    action.run(async () => {
      setResult(null);
      const query = new URLSearchParams({
        inicio: utc(form.get("inicio")),
        fin: utc(form.get("fin")),
      });
      setResult(
        await api(
          `/reservas/espacios/${selected}/${clima ? "planificacion-exterior" : "disponibilidad"}?${query}`,
        ),
      );
    });
  }
  return (
    <>
      <h1>Un lugar para cada plan</h1>
      <p className="muted">
        {admin
          ? "Administra espacios activos e inactivos sin perder sus reservas."
          : "Explora los espacios activos y consulta sus horarios."}
      </p>
      {action.feedback}
      <div className="actions">
        {admin && (
          <button disabled={action.busy} onClick={() => openForm()}>
            Crear espacio
          </button>
        )}
        <button
          className="ghost"
          disabled={action.busy}
          onClick={() => action.run(load)}
        >
          Actualizar espacios
        </button>
      </div>
      {admin && formOpen && (
        <section className="card space-form">
          <h2>
            {editingId === null
              ? "Crear espacio"
              : `Editar espacio #${editingId}`}
          </h2>
          <form onSubmit={save}>
            <div className="form-grid">
              <Campo
                label="Nombre del espacio"
                value={datos.nombre}
                maxLength={150}
                required
                onChange={(e) => setDatos({ ...datos, nombre: e.target.value })}
              />
              <Campo label="Tipo de espacio">
                <select
                  value={datos.tipo}
                  onChange={(e) => setDatos({ ...datos, tipo: e.target.value })}
                >
                  <option value="1">Salón</option>
                  <option value="2">Cancha</option>
                  <option value="3">Equipo</option>
                </select>
              </Campo>
            </div>
            <div className="actions">
              <button disabled={action.busy}>Guardar espacio</button>
              <button
                type="button"
                className="secondary"
                disabled={action.busy}
                onClick={() => setFormOpen(false)}
              >
                Cancelar edición
              </button>
            </div>
          </form>
        </section>
      )}
      <div className="space-grid">
        {items.map((e) => (
          <article
            className={`space-card ${String(e.id) === selected ? "selected" : ""}`}
            key={e.id}
          >
            <button
              className="space-choice"
              onClick={() => {
                setSelected(String(e.id));
                setResult(null);
              }}
            >
              <div className={`space-art type-${e.tipo}`}>
                {e.tipo === 2 ? "◉" : e.tipo === 1 ? "▦" : "⌘"}
              </div>
              <div className="space-info">
                <Estado>
                  {{ 1: "Salón", 2: "Cancha", 3: "Equipo" }[e.tipo]}
                </Estado>
                <h3>{e.nombre}</h3>
                <small>
                  Espacio #{e.id} · {e.activo ? "Activo" : "Inactivo"}
                </small>
              </div>
            </button>
            {admin && (
              <div className="actions space-actions">
                <button
                  className="small secondary"
                  disabled={action.busy}
                  onClick={() => openForm(e)}
                >
                  Editar
                </button>
                <button
                  className="small secondary"
                  disabled={action.busy}
                  onClick={() => toggle(e)}
                >
                  {e.activo ? "Desactivar" : "Activar"}
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
      {!items.length && !action.busy && (
        <p>
          {admin
            ? "No hay espacios. Usa Crear espacio para preparar el primero."
            : "No hay espacios activos disponibles."}
        </p>
      )}
      <section className="card">
        <h2>Consulta un horario</h2>
        <p className="muted">
          Selecciona un espacio arriba. Introduce los horarios de República
          Dominicana (America/Santo_Domingo); se envían a la API en UTC.
        </p>
        <form onSubmit={check}>
          <div className="form-grid">
            <Campo
              label="Inicio"
              name="inicio"
              type="datetime-local"
              required
            />
            <Campo label="Fin" name="fin" type="datetime-local" required />
          </div>
          <div className="actions">
            <button disabled={!elegido?.activo || action.busy}>
              Consultar disponibilidad
            </button>
            <button
              type="submit"
              className="secondary"
              disabled={
                !elegido?.activo ||
                action.busy ||
                items.find((x) => String(x.id) === selected)?.tipo !== 2
              }
              onClick={(e) => {
                e.preventDefault();
                check(
                  { preventDefault() {}, currentTarget: e.currentTarget.form },
                  true,
                );
              }}
            >
              Planificación exterior
            </button>
          </div>
        </form>
        {result && (
          <div className="result">
            <h3>
              {result.disponible ? "Horario disponible" : "Horario ocupado"}
            </h3>
            {result.motivo && <p>{result.motivo}</p>}
            {result.recomendado !== undefined && (
              <Estado>
                {result.recomendado ? "Recomendado" : "No recomendado"}
              </Estado>
            )}
          </div>
        )}
        <p className="muted">
          La API de clima devuelve una recomendación por lluvia y viento, no
          mediciones meteorológicas crudas. Si falta la clave o cobertura, se
          muestra el HTTP 503 real.
        </p>
      </section>
    </>
  );
}
