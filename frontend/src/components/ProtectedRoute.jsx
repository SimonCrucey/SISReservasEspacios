import { Navigate } from "react-router-dom";
export default function ProtectedRoute({ user, admin = false, children }) {
  if (!user) return <Navigate to="/login" replace />;
  if (admin && user.rol !== "Administrador")
    return (
      <div className="card">
        <h2>Acceso restringido</h2>
        <p>
          Esta pantalla requiere el rol Administrador. La API también verifica
          el rol.
        </p>
      </div>
    );
  return children;
}
