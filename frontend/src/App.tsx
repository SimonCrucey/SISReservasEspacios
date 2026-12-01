import { Component, lazy, Suspense, type ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "./app/theme";
import { AuthProvider, useAuth } from "./app/auth";
import { ToastProvider, Button, Empty } from "./components/ui";
import { ApiError } from "./lib/api";
import Layout from "./components/layout";
import AuthPage from "./pages/auth";
const Dashboard = lazy(() => import("./pages/dashboard"));
const Spaces = lazy(() => import("./pages/spaces"));
const Bookings = lazy(() => import("./pages/bookings"));
const Permissions = lazy(() => import("./pages/permissions"));
const Documents = lazy(() => import("./pages/documents"));
const Users = lazy(() => import("./pages/users"));
const Notifications = lazy(() => import("./pages/notifications"));
const Reports = lazy(() => import("./pages/reports"));
const Audit = lazy(() => import("./pages/audit"));
const Mails = lazy(() => import("./pages/mails"));
const Account = lazy(() => import("./pages/account"));
const cache = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      refetchOnWindowFocus: false,
      retry: (count, error) =>
        count < 1 &&
        (!(error instanceof ApiError) ||
          error.status === 0 ||
          error.status >= 500),
    },
    mutations: { retry: false },
  },
});
function Protected({
  children,
  admin = false,
}: {
  children: ReactNode;
  admin?: boolean;
}) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user)
    return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (admin && user.rol !== "Administrador")
    return (
      <Empty
        title="No tienes acceso a esta sección"
        description="Esta consulta está reservada a administradores. La autorización también se verifica en el servidor."
      />
    );
  return <>{children}</>;
}
function PublicAuth({
  mode,
}: {
  mode:
    "login" | "registro" | "activar" | "reenviar" | "recuperar" | "restablecer";
}) {
  const { user } = useAuth();
  return user ? <Navigate to="/" replace /> : <AuthPage mode={mode} />;
}
class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="fatal-error">
        <Empty
          title="Algo no salió como esperábamos"
          description="Recarga la página para volver a tu espacio. Tus datos permanecen en el servidor."
          action={
            <Button onClick={() => window.location.reload()}>Recargar</Button>
          }
        />
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <QueryClientProvider client={cache}>
          <ToastProvider>
            <BrowserRouter>
              <AuthProvider>
                <Suspense
                  fallback={
                    <div className="empty-state" role="status">
                      Cargando tu espacio…
                    </div>
                  }
                >
                  <Routes>
                    {(
                      [
                        "login",
                        "registro",
                        "activar",
                        "reenviar",
                        "recuperar",
                        "restablecer",
                      ] as const
                    ).map((mode) => (
                      <Route
                        key={mode}
                        path={`/${mode}`}
                        element={<PublicAuth mode={mode} />}
                      />
                    ))}
                    <Route
                      element={
                        <Protected>
                          <Layout />
                        </Protected>
                      }
                    >
                      <Route index element={<Dashboard />} />
                      <Route path="espacios" element={<Spaces />} />
                      <Route path="reservas" element={<Bookings />} />
                      <Route path="permisos" element={<Permissions />} />
                      <Route path="documentos" element={<Documents />} />
                      <Route path="usuarios" element={<Users />} />
                      <Route
                        path="notificaciones"
                        element={<Notifications />}
                      />
                      <Route path="reportes" element={<Reports />} />
                      <Route
                        path="auditoria"
                        element={
                          <Protected admin>
                            <Audit />
                          </Protected>
                        }
                      />
                      <Route
                        path="correos"
                        element={
                          <Protected admin>
                            <Mails />
                          </Protected>
                        }
                      />
                      <Route path="cuenta" element={<Account />} />
                      <Route
                        path="*"
                        element={
                          <Empty
                            title="Esta página no existe"
                            description="Vuelve al resumen para encontrar tu próxima operación."
                            action={<a href="/">Volver al inicio</a>}
                          />
                        }
                      />
                    </Route>
                  </Routes>
                </Suspense>
              </AuthProvider>
            </BrowserRouter>
          </ToastProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
