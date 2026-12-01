import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../app/auth";
import { useApiQuery } from "../app/queries";
import { api } from "../lib/api";
import type { ManagedUser, UserSummary } from "../lib/types";
import {
  Badge,
  Button,
  Card,
  Confirm,
  PageHeader,
  QueryStatus,
  SearchField,
  Select,
  Table,
  useAction,
} from "../components/ui";
export default function Users() {
  const { user } = useAuth();
  const admin = user?.rol === "Administrador";
  const cache = useQueryClient();
  const q = useApiQuery<(ManagedUser | UserSummary)[]>(["users"], "/users");
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<ManagedUser | null>(null);
  const [op, setOp] = useState("");
  const [role, setRole] = useState("2");
  const action = useAction();
  const rows = (q.data || []).filter((r) =>
    r.nombre.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        eyebrow="PERSONAS Y ACCESO"
        title={admin ? "Administración de usuarios" : "Directorio de usuarios"}
        description={
          admin
            ? "Gestiona roles, acceso y recuperación de cuentas."
            : "Esta consulta requiere el permiso Consultar usuarios. Los datos privados permanecen protegidos."
        }
      />
      <Card>
        <div className="toolbar">
          <h2>{admin ? "Usuarios del sistema" : "Nombres disponibles"}</h2>
          <SearchField value={search} onChange={setSearch} />
        </div>
        <QueryStatus pending={q.isPending} error={q.error} retry={q.refetch}>
          <Table
            rows={rows}
            rowKey={(r) => r.id}
            label="Usuarios"
            columns={[
              { label: "Nombre", render: (r) => <strong>{r.nombre}</strong> },
              ...(admin
                ? [
                    {
                      label: "Correo",
                      render: (r: ManagedUser | UserSummary) =>
                        "email" in r ? r.email : "—",
                    },
                    {
                      label: "Rol",
                      render: (r: ManagedUser | UserSummary) =>
                        "rol" in r
                          ? r.rol === 1
                            ? "Administrador"
                            : "Estándar"
                          : "—",
                    },
                    {
                      label: "Estado",
                      render: (r: ManagedUser | UserSummary) =>
                        "activo" in r ? (
                          <Badge tone={r.activo ? "green" : "neutral"}>
                            {r.activo ? "Activo" : "Inactivo"}
                          </Badge>
                        ) : (
                          "—"
                        ),
                    },
                    {
                      label: "Acciones",
                      render: (r: ManagedUser | UserSummary) =>
                        "rol" in r ? (
                          <div className="inline-actions">
                            <Button
                              variant="ghost"
                              disabled={r.id === user?.id}
                              onClick={() => {
                                action.clear();
                                setTarget(r);
                                setRole(String(r.rol));
                                setOp("role");
                              }}
                            >
                              Rol
                            </Button>
                            <Button
                              variant="ghost"
                              disabled={r.id === user?.id}
                              onClick={() => {
                                action.clear();
                                setTarget(r);
                                setOp(r.activo ? "deactivate" : "activate");
                              }}
                            >
                              {r.activo ? "Desactivar" : "Reactivar"}
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => {
                                action.clear();
                                setTarget(r);
                                setOp("reset");
                              }}
                            >
                              Restablecer
                            </Button>
                          </div>
                        ) : null,
                    },
                  ]
                : []),
            ]}
          />
        </QueryStatus>
      </Card>
      {target && (
        <Card>
          <h2>Operación sobre {target.nombre}</h2>
          {op === "role" && (
            <Select
              label="Nuevo rol"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="1">Administrador</option>
              <option value="2">Estándar</option>
            </Select>
          )}
          <p>
            {op === "reset"
              ? "Se iniciará el flujo legítimo de recuperación. La cuenta recibirá un código; no se establece una contraseña desde este panel."
              : op === "role"
                ? "Cambiar el rol puede revocar las sesiones del usuario."
                : op === "deactivate"
                  ? "Se retirará el acceso de esta cuenta."
                  : "Se reactivará el acceso de esta cuenta."}
          </p>
          {action.feedback}
          <div className="inline-actions">
            <Button
              variant="secondary"
              disabled={action.busy}
              onClick={() => setTarget(null)}
            >
              Cancelar
            </Button>
            <Button
              loading={action.busy}
              onClick={() =>
                void action.run(async () => {
                  if (op === "reset")
                    await api(`/passwords/${target.id}/force-reset`, {
                      method: "POST",
                    });
                  else
                    await api(`/users/${target.id}/${op}`, {
                      method: op === "role" ? "PUT" : "POST",
                      body: op === "role" ? { rol: Number(role) } : undefined,
                    });
                  setTarget(null);
                  await cache.invalidateQueries();
                }, "Operación completada.")
              }
            >
              Confirmar operación
            </Button>
          </div>
        </Card>
      )}
    </>
  );
}
