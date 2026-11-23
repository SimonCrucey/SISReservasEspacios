import { useEffect, useState } from "react";
import { api, utc } from "../services/api.js";
import { Campo, Estado, useAccion } from "../components/UI.jsx";

export default function Espacios() {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState("");
  const [result, setResult] = useState(null);
  const action = useAccion();
  useEffect(() => {
    action.run(async () => setItems(await api("/reservas/espacios")));
  }, []);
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
        Explora los espacios activos y consulta sus horarios.
      </p>
      {action.feedback}
      <div className="space-grid">
        {items.map((e) => (
          <button
            className={`space-card ${String(e.id) === selected ? "selected" : ""}`}
            key={e.id}
            onClick={() => {
              setSelected(String(e.id));
              setResult(null);
            }}
          >
            <div className={`space-art type-${e.tipo}`}>
              {e.tipo === 2 ? "◉" : e.tipo === 1 ? "▦" : "⌘"}
            </div>
            <div>
              <Estado>
                {{ 1: "Salón", 2: "Cancha", 3: "Equipo" }[e.tipo]}
              </Estado>
              <h3>{e.nombre}</h3>
              <small>Espacio #{e.id} · Activo</small>
            </div>
          </button>
        ))}
      </div>
      {!items.length && !action.busy && (
        <p>
          No hay espacios activos. El administrador debe prepararlos por el
          mecanismo documentado.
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
            <button disabled={!selected || action.busy}>
              Consultar disponibilidad
            </button>
            <button
              type="submit"
              className="secondary"
              disabled={
                !selected ||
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
