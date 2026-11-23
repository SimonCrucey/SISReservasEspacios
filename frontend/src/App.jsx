import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { api, setSessionToken } from "./services/api.js";
import Sidebar from "./components/Sidebar.jsx";
import Navbar from "./components/Navbar.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import { Mensaje } from "./components/UI.jsx";
import Auth from "./pages/Auth.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Espacios from "./pages/Espacios.jsx";
import Reservas from "./pages/Reservas.jsx";
import Permisos from "./pages/Permisos.jsx";
import Notificaciones from "./pages/Notificaciones.jsx";
import Reportes from "./pages/Reportes.jsx";
import Correos from "./pages/Correos.jsx";
import Documentos from "./pages/Documentos.jsx";
import Cuenta from "./pages/Cuenta.jsx";
import Usuarios from "./pages/Usuarios.jsx";

export default function App() {
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const location = useLocation();
  function close() {
    setSessionToken("");
    setUser(null);
  }
  useEffect(() => {
    window.addEventListener("sesion-expirada", close);
    return () => window.removeEventListener("sesion-expirada", close);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    setError("");
  }, [location.pathname]);
  async function login(email, password) {
    const result = await api("/auth/login", {
      method: "POST",
      body: { email, password },
    });
    if (!result?.sessionToken)
      throw new Error(result?.message || "No se recibió una sesión válida.");
    setSessionToken(result.sessionToken);
    try {
      setUser(await api("/auth/me"));
    } catch (e) {
      close();
      throw e;
    }
  }
  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
      close();
    } catch (e) {
      setError(e.message);
    }
  }
  const guard = (page, admin = false) => (
    <ProtectedRoute user={user} admin={admin}>
      {page}
    </ProtectedRoute>
  );
  const content = (
    <Routes>
      {["login", "registro", "activar", "recuperar", "restablecer"].map(
        (mode) => (
          <Route
            key={mode}
            path={`/${mode}`}
            element={
              user ? (
                <Navigate to="/" replace />
              ) : (
                <Auth key={mode} mode={mode} login={login} />
              )
            }
          />
        ),
      )}
      <Route path="/" element={guard(<Dashboard user={user} />)} />
      <Route path="/espacios" element={guard(<Espacios user={user} />)} />
      <Route path="/reservas" element={guard(<Reservas user={user} />)} />
      <Route path="/permisos" element={guard(<Permisos user={user} />)} />
      <Route path="/notificaciones" element={guard(<Notificaciones />)} />
      <Route path="/reportes" element={guard(<Reportes />)} />
      <Route path="/documentos" element={guard(<Documentos />)} />
      <Route
        path="/cuenta"
        element={guard(<Cuenta user={user} close={close} />)}
      />
      <Route path="/usuarios" element={guard(<Usuarios user={user} />, true)} />
      <Route path="/correos" element={guard(<Correos />, true)} />
      <Route
        path="*"
        element={<Navigate to={user ? "/" : "/login"} replace />}
      />
    </Routes>
  );
  return user ? (
    <div className="app-layout">
      <Sidebar user={user} />
      <div className="workspace">
        <Navbar user={user} logout={logout} />
        <main>
          <Mensaje error>{error}</Mensaje>
          {content}
        </main>
        <footer>
          SISReservasEspacios · ITLA <span>Hecho para organizar mejor.</span>
        </footer>
      </div>
    </div>
  ) : (
    content
  );
}
