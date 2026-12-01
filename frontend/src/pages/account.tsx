import { useState } from "react";
import { useAuth } from "../app/auth";
import { api } from "../lib/api";
import {
  Badge,
  Button,
  Card,
  Field,
  PageHeader,
  useAction,
} from "../components/ui";
export default function Account() {
  const { user, close } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const action = useAction();
  return (
    <>
      <PageHeader
        eyebrow="PREFERENCIAS PERSONALES"
        title="Mi cuenta"
        description="Tu identidad y la seguridad de tu sesión."
      />
      <div className="dashboard-grid">
        <Card>
          <h2>Perfil</h2>
          <dl className="details">
            <dt>Nombre</dt>
            <dd>{user?.nombre}</dd>
            <dt>Correo</dt>
            <dd>{user?.email}</dd>
            <dt>Rol</dt>
            <dd>
              <Badge tone="blue">
                {user?.rol === "Administrador" ? "Administrador" : "Estándar"}
              </Badge>
            </dd>
          </dl>
          <p className="muted">
            La sesión solo permanece en la memoria de esta pestaña. Al recargar
            debes iniciar sesión nuevamente.
          </p>
        </Card>
        <Card>
          <h2>Cambiar contraseña</h2>
          <p>Después del cambio se revocan tus sesiones, incluida esta.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action.run(async () => {
                await api("/passwords/change", {
                  method: "POST",
                  body: { passwordActual: current, nuevaPassword: next },
                });
                setCurrent("");
                setNext("");
                close(
                  "Contraseña actualizada. Inicia sesión con tu nueva contraseña.",
                );
              });
            }}
          >
            <Field
              label="Contraseña actual"
              type="password"
              required
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
            <Field
              label="Nueva contraseña"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              hint="Al menos ocho caracteres, con letras y números."
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            {action.feedback}
            <Button loading={action.busy}>Cambiar y cerrar sesiones</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
