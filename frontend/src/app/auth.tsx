import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError, onSessionExpired, setSessionToken } from "../lib/api";
import type { User } from "../lib/types";
interface Auth {
  user: User | null;
  notice: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  close: (message?: string) => void;
}
const AuthContext = createContext<Auth | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [notice, setNotice] = useState("");
  function close(message = "") {
    setSessionToken("");
    setUser(null);
    setNotice(message);
    void cache.cancelQueries();
    cache.clear();
  }
  useEffect(() => {
    onSessionExpired(() =>
      close("Tu sesión dejó de ser válida (HTTP 401). Inicia sesión de nuevo."),
    );
    return () => onSessionExpired(undefined);
  }, [cache]);
  async function login(email: string, password: string) {
    const r = await api<{ sessionToken: string | null; message: string }>(
      "/auth/login",
      { method: "POST", body: { email, password }, anonymous: true },
    );
    if (!r?.sessionToken)
      throw new ApiError(
        200,
        r?.message || "La cuenta todavía no puede iniciar sesión.",
      );
    cache.clear();
    setSessionToken(r.sessionToken);
    try {
      const profile = await api<User>("/auth/me");
      if (profile.rol !== "Administrador" && profile.rol !== "Estandar")
        throw new Error("El rol de la cuenta no está admitido.");
      setUser(profile);
      setNotice("");
    } catch (e) {
      close();
      throw e;
    }
  }
  async function logout() {
    await api("/auth/logout", { method: "POST" });
    close("Has cerrado sesión correctamente.");
  }
  return (
    <AuthContext.Provider value={{ user, notice, login, logout, close }}>
      {children}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("Falta el contexto de sesión.");
  return ctx;
}
