import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../app/auth";
import { api } from "../lib/api";
import { Brand, ThemeSelect } from "../components/layout";
import { Alert, Button, Field, useAction } from "../components/ui";
const content = {
  login: {
    tag: "BIENVENIDO DE NUEVO",
    title: "Todo empieza en tu espacio.",
    description: "Entra a tu cuenta y organiza lo que viene.",
    button: "Iniciar sesión",
  },
  registro: {
    tag: "UN NUEVO COMIENZO",
    title: "Haz espacio para tus ideas.",
    description: "Crea tu cuenta. Después podrás activarla desde tu correo.",
    button: "Crear cuenta",
  },
  activar: {
    tag: "UN PASO MÁS",
    title: "Tu cuenta, lista para empezar.",
    description: "Pega el enlace de activación que recibiste por correo.",
    button: "Activar mi cuenta",
  },
  reenviar: {
    tag: "SIGAMOS ADELANTE",
    title: "Un nuevo enlace para ti.",
    description:
      "Solicita otro enlace de activación. El anterior dejará de ser válido.",
    button: "Reenviar activación",
  },
  recuperar: {
    tag: "RECUPERA TU ACCESO",
    title: "Volvamos a conectar.",
    description:
      "Te enviaremos las instrucciones si el correo corresponde a una cuenta.",
    button: "Solicitar recuperación",
  },
  restablecer: {
    tag: "VUELVE A TU ESPACIO",
    title: "Un acceso renovado.",
    description: "Usa el código recibido para elegir una nueva contraseña.",
    button: "Restablecer contraseña",
  },
};
export default function AuthPage({ mode }: { mode: keyof typeof content }) {
  const { login, notice } = useAuth();
  const action = useAction();
  const nav = useNavigate();
  const loc = useLocation();
  const [values, setValues] = useState<Record<string, string>>({});
  const [show, setShow] = useState(false);
  const [success, setSuccess] = useState("");
  const c = content[mode];
  const initialized = useRef<string | null>(null);
  useEffect(() => {
    if (initialized.current === mode) return;
    initialized.current = mode;
    setValues({});
    setSuccess("");
    action.clear();
    setShow(false);
    const q = new URLSearchParams(window.location.search);
    if (mode === "activar" && q.get("email") && q.get("token")) {
      setValues({ enlace: `${window.location.origin}/api/auth/activate?${q}` });
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
    }
    if (mode === "restablecer" && q.get("token")) {
      setValues({ token: q.get("token")! });
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
    }
  }, [mode]);
  const field = (
    name: string,
    label: string,
    type = "text",
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <Field
      key={name}
      label={label}
      name={name}
      type={type}
      required
      value={values[name] || ""}
      onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
      {...extra}
    />
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    setSuccess("");
    await action.run(async () => {
      if (mode === "login") {
        await login(values.email.trim(), values.password);
        const from = (loc.state as { from?: string } | null)?.from;
        nav(
          from && from.startsWith("/") && !from.startsWith("//") ? from : "/",
          { replace: true },
        );
      }
      if (mode === "registro") {
        const r = await api<{ message: string }>("/auth/register", {
          method: "POST",
          body: {
            nombre: values.nombre.trim(),
            email: values.email.trim(),
            password: values.password,
          },
          anonymous: true,
        });
        setSuccess(`HTTP 200 · ${r.message}`);
      }
      if (mode === "activar") {
        let url: URL;
        try {
          url = new URL(values.enlace);
        } catch {
          throw new Error("Pega el enlace completo recibido por correo.");
        }
        const email = url.searchParams.get("email"),
          token = url.searchParams.get("token");
        if (!email || !token)
          throw new Error("El enlace debe incluir email y token.");
        await api(`/auth/activate?${new URLSearchParams({ email, token })}`, {
          anonymous: true,
        });
        setSuccess("HTTP 200 · Cuenta activada. Ya puedes iniciar sesión.");
      }
      if (mode === "reenviar") {
        await api("/auth/resend-activation", {
          method: "POST",
          body: values.email.trim(),
          anonymous: true,
        });
        setSuccess(
          "HTTP 200 · Si la cuenta puede recibir una activación, se ha solicitado un nuevo enlace.",
        );
      }
      if (mode === "recuperar") {
        await api("/passwords/recovery", {
          method: "POST",
          body: { email: values.email.trim() },
          anonymous: true,
        });
        setSuccess(
          "HTTP 200 · Si la cuenta existe, se ha iniciado la recuperación. Revisa tu correo.",
        );
      }
      if (mode === "restablecer") {
        await api("/passwords/reset", {
          method: "POST",
          body: { token: values.token.trim(), nuevaPassword: values.password },
          anonymous: true,
        });
        setSuccess(
          "HTTP 200 · Contraseña restablecida. Inicia sesión con tu nueva contraseña.",
        );
      }
    });
    setValues((v) => ({ ...v, password: "", token: "", enlace: "" }));
  }
  return (
    <div className="auth-layout">
      <aside className="auth-story">
        <Brand />
        <div className="auth-story-content">
          <span className="pill-outline">
            <span className="live-dot" />
            UN LUGAR PARA CADA PLAN
          </span>
          <h1>
            Menos coordinar.
            <br />
            Más <em>hacer.</em>
          </h1>
          <p>
            Espacios, personas y planes.
            <br />
            Todo conectado, en un solo lugar.
          </p>
          <div className="auth-illustration" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="space-block space-block-a">
              <i />
              <i />
              <i />
            </div>
            <div className="space-block space-block-b" />
            <span className="floating-dot dot-a" />
            <span className="floating-dot dot-b" />
            <span className="crosshair cross-a">+</span>
            <span className="crosshair cross-b">+</span>
          </div>
        </div>
        <p className="auth-story-footer">
          <ShieldCheck size={16} />
          Tu próximo plan empieza aquí.
        </p>
      </aside>
      <section className="auth-main">
        <header className="auth-topbar">
          <span className="mobile-only">
            <Brand />
          </span>
          <span />
          <ThemeSelect />
        </header>
        <div className="auth-form">
          <p className="eyebrow">{c.tag}</p>
          <h2>{c.title}</h2>
          <p className="auth-description">{c.description}</p>
          {mode === "login" && notice && <Alert tone="info">{notice}</Alert>}
          {action.feedback}
          {success && <Alert tone="success">{success}</Alert>}
          <form onSubmit={submit}>
            {mode === "registro" &&
              field("nombre", "Nombre completo", "text", {
                maxLength: 150,
                autoComplete: "name",
              })}
            {["login", "registro", "recuperar", "reenviar"].includes(mode) &&
              field("email", "Correo electrónico", "email", {
                maxLength: 320,
                autoComplete: "username",
                placeholder: "tu@correo.com",
              })}
            {["login", "registro", "restablecer"].includes(mode) && (
              <div className="password-field">
                {field(
                  "password",
                  mode === "restablecer" ? "Nueva contraseña" : "Contraseña",
                  show ? "text" : "password",
                  {
                    autoComplete:
                      mode === "login" ? "current-password" : "new-password",
                    minLength: mode === "login" ? undefined : 8,
                  },
                )}
                <button
                  type="button"
                  aria-label={
                    show ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  onClick={() => setShow((v) => !v)}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            )}
            {mode === "activar" &&
              field("enlace", "Enlace de activación", "password", {
                autoComplete: "off",
                placeholder: "Pega el enlace recibido",
              })}
            {mode === "restablecer" &&
              field("token", "Código de recuperación", "password", {
                autoComplete: "off",
              })}
            {mode === "login" && (
              <Link className="forgot-link" to="/recuperar">
                ¿Olvidaste tu contraseña?
              </Link>
            )}
            {["registro", "restablecer"].includes(mode) && (
              <p className="field-hint">
                Al menos 8 caracteres, incluyendo letras y números.
              </p>
            )}
            <Button type="submit" loading={action.busy} className="button-full">
              {action.busy ? "Un momento…" : c.button}
              <ArrowRight size={17} />
            </Button>
          </form>
          {mode === "login" ? (
            <p className="auth-switch">
              ¿Todavía no tienes cuenta?{" "}
              <Link to="/registro">
                Regístrate <ArrowUpRight size={14} />
              </Link>
            </p>
          ) : (
            <p className="auth-switch">
              <Link to="/login">
                Volver a iniciar sesión <ArrowUpRight size={14} />
              </Link>
            </p>
          )}
          <div className="auth-secondary-links">
            {mode === "login" && <Link to="/activar">Activar cuenta</Link>}
            {["login", "activar"].includes(mode) && (
              <Link to="/reenviar">Reenviar activación</Link>
            )}
            {mode === "recuperar" && (
              <Link to="/restablecer">Ya tengo mi código</Link>
            )}
          </div>
        </div>
        <footer className="auth-footer">
          SISReservasEspacios · Organiza lo que sigue.
        </footer>
      </section>
    </div>
  );
}
