import { api } from "../services/api.js";
import { Campo, useAccion } from "../components/UI.jsx";
export default function Cuenta({ user, close }) {
  const action = useAccion();
  return (
    <>
      <h1>Tu cuenta</h1>
      <section className="card">
        <h2>{user.nombre}</h2>
        <p>
          {user.email} · {user.rol}
        </p>
        <p className="muted">
          La sesión vive solo en memoria. Recargar la página requiere iniciar
          sesión de nuevo.
        </p>
      </section>
      <section className="card">
        <h2>Cambiar contraseña</h2>
        <p className="muted">
          Después del cambio se revocan las sesiones. Deberás volver a entrar.
        </p>
        {action.feedback}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const v = new FormData(form);
            action.run(async () => {
              await api("/passwords/change", {
                method: "POST",
                body: {
                  passwordActual: v.get("actual"),
                  nuevaPassword: v.get("nueva"),
                },
              });
              form.reset();
              close();
            });
          }}
        >
          <div className="form-grid">
            <Campo
              label="Contraseña actual"
              name="actual"
              type="password"
              autoComplete="current-password"
              required
            />
            <Campo
              label="Nueva contraseña"
              name="nueva"
              type="password"
              minLength={8}
              autoComplete="new-password"
              required
            />
          </div>
          <button disabled={action.busy}>Cambiar contraseña</button>
        </form>
      </section>
    </>
  );
}
