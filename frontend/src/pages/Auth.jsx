import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../services/api.js";
import { Campo, useAccion } from "../components/UI.jsx";

export default function Auth({ mode, login }) {
  const [values, setValues] = useState({});
  const action = useAccion();
  const navigate = useNavigate();
  const titles = {
    login: "Bienvenido de nuevo",
    registro: "Tu próximo plan empieza aquí",
    activar: "Activa tu cuenta",
    recuperar: "Recupera tu acceso",
    restablecer: "Elige una nueva contraseña",
  };
  function field(key, label, type = "text", extra = {}) {
    return (
      <Campo
        key={key}
        label={label}
        type={type}
        required
        value={values[key] || ""}
        onChange={(e) => setValues({ ...values, [key]: e.target.value })}
        {...extra}
      />
    );
  }
  async function submit(e) {
    e.preventDefault();
    await action.run(
      async () => {
        if (mode === "login") {
          await login(values.email, values.password);
          navigate("/");
        }
        if (mode === "registro")
          await api("/auth/register", {
            method: "POST",
            body: {
              nombre: values.nombre,
              email: values.email,
              password: values.password,
            },
          });
        if (mode === "activar") {
          const url = new URL(values.enlace);
          if (!url.searchParams.get("email") || !url.searchParams.get("token"))
            throw new Error("El enlace debe contener email y token.");
          // Solo extraemos parámetros: nunca hacemos fetch hacia el origen pegado.
          await api(
            `/auth/activate?${new URLSearchParams({ email: url.searchParams.get("email"), token: url.searchParams.get("token") })}`,
          );
        }
        if (mode === "recuperar")
          await api("/passwords/recovery", {
            method: "POST",
            body: { email: values.email },
          });
        if (mode === "restablecer")
          await api("/passwords/reset", {
            method: "POST",
            body: { token: values.token, nuevaPassword: values.password },
          });
      },
      mode === "registro"
        ? "HTTP 200: cuenta registrada. Revisa el correo y activa tu cuenta antes de entrar."
        : mode === "recuperar"
          ? "HTTP 200: si la cuenta existe, se ha iniciado la recuperación. Revisa el correo."
          : mode === "activar"
            ? "HTTP 200: cuenta activada. Ya puedes iniciar sesión."
            : "HTTP 200: contraseña restablecida. Inicia sesión.",
    );
    if (mode === "login" || mode === "restablecer" || mode === "activar")
      setValues((v) => ({ ...v, password: "", token: "", enlace: "" }));
  }
  return (
    <div className="auth-layout">
      <section className="auth-story">
        <Link className="brand" to="/login">
          SR
          <small>
            SISReservas<span>GESTIÓN DE ESPACIOS</span>
          </small>
        </Link>
        <div>
          <p className="eyebrow">MENOS COORDINACIÓN. MÁS POSIBILIDADES.</p>
          <h1>
            Tu espacio.
            <br />
            Tu momento.
            <br />
            <em>Todo en orden.</em>
          </h1>
          <p>
            Salones, canchas y equipos.
            <br />
            Un solo lugar para organizar lo que sigue.
          </p>
        </div>
        <small>PROGRAMACIÓN III · ITLA</small>
      </section>
      <section className="auth-form">
        <div>
          <p className="eyebrow">EMPIEZA POR AQUÍ</p>
          <h2>{titles[mode]}</h2>
          <p className="muted">
            {mode === "login"
              ? "Entra con tu cuenta activa para gestionar tus espacios."
              : "Usamos el flujo seguro de la API existente."}
          </p>
          {action.feedback}
          <form onSubmit={submit}>
            {mode === "registro" &&
              field("nombre", "Nombre", "text", {
                maxLength: 150,
                autoComplete: "name",
              })}
            {["login", "registro", "recuperar"].includes(mode) &&
              field("email", "Correo electrónico", "email", {
                autoComplete: "username",
              })}
            {["login", "registro", "restablecer"].includes(mode) &&
              field(
                "password",
                mode === "restablecer" ? "Nueva contraseña" : "Contraseña",
                "password",
                {
                  minLength: 8,
                  autoComplete:
                    mode === "login" ? "current-password" : "new-password",
                },
              )}
            {mode === "activar" &&
              field(
                "enlace",
                "Enlace completo recibido por correo",
                "password",
                { autoComplete: "off" },
              )}
            {mode === "restablecer" &&
              field("token", "Código recibido por correo", "password", {
                autoComplete: "off",
              })}
            <button disabled={action.busy}>
              {action.busy
                ? "Procesando…"
                : mode === "login"
                  ? "Entrar a mi espacio →"
                  : "Continuar →"}
            </button>
          </form>
          <div className="auth-links">
            <Link to="/login">Iniciar sesión</Link>
            <Link to="/registro">Crear cuenta</Link>
            <Link to="/activar">Activar cuenta</Link>
            <Link to="/recuperar">Recuperar acceso</Link>
            <Link to="/restablecer">Usar código</Link>
          </div>
          {mode === "registro" && (
            <p className="muted">
              Mínimo 8 caracteres, con letras y números. No guardamos
              contraseñas en el navegador.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
