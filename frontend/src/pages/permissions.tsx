import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../app/auth";
import { useApiQuery } from "../app/queries";
import { api } from "../lib/api";
import { dateTime } from "../lib/dates";
import { permissions, type PermissionRequest } from "../lib/types";
import {
  Button,
  Card,
  Confirm,
  Dialog,
  Field,
  PageHeader,
  QueryStatus,
  SearchField,
  Select,
  StateBadge,
  Table,
  useAction,
  Empty,
} from "../components/ui";
export default function Permissions() {
  const { user } = useAuth();
  const admin = user?.rol === "Administrador";
  const cache = useQueryClient();
  const [tab, setTab] = useState("mine");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState("4");
  const [selected, setSelected] = useState<PermissionRequest | null>(null);
  const [operation, setOperation] = useState<"approve" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const action = useAction();
  const q = useApiQuery<PermissionRequest[]>(
    ["permissions", tab],
    `/permission-requests/${tab}`,
  );
  const rows = (q.data || []).filter((r) =>
    `${r.solicitanteNombre} ${permissions[r.permiso]} ${r.id}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  async function resolve() {
    if (!selected || !operation) return;
    await action.run(async () => {
      await api(`/permission-requests/${selected.id}/${operation}`, {
        method: "POST",
        body: operation === "reject" ? { motivoRechazo: reason } : undefined,
      });
      setSelected(null);
      setOperation(null);
      await cache.invalidateQueries();
    }, "Solicitud resuelta. HTTP 200");
  }
  return (
    <>
      <PageHeader
        eyebrow="ACCESO A FUNCIONALIDADES"
        title="Gestión de permisos"
        description="Solicitudes, decisiones y permisos efectivos."
        actions={
          !admin && (
            <Button
              onClick={() => {
                action.clear();
                setOpen(true);
              }}
            >
              Solicitar permiso
            </Button>
          )
        }
      />
      <Card>
        <div className="toolbar">
          <div className="tabs">
            <Button
              variant={tab === "mine" ? "primary" : "ghost"}
              onClick={() => setTab("mine")}
            >
              Mis solicitudes
            </Button>
            {admin && (
              <Button
                variant={tab === "pending" ? "primary" : "ghost"}
                onClick={() => setTab("pending")}
              >
                Pendientes de resolver
              </Button>
            )}
          </div>
          <SearchField value={search} onChange={setSearch} />
        </div>
        <QueryStatus pending={q.isPending} error={q.error} retry={q.refetch}>
          <Table
            rows={rows}
            rowKey={(r) => r.id}
            label="Solicitudes de permisos"
            columns={[
              {
                label: "Permiso",
                render: (r) => <strong>{permissions[r.permiso]}</strong>,
              },
              { label: "Solicitante", render: (r) => r.solicitanteNombre },
              { label: "Creada", render: (r) => dateTime(r.creadaEn) },
              {
                label: "Estado",
                render: (r) => <StateBadge kind="request" state={r.estado} />,
              },
              {
                label: "Detalle",
                render: (r) => (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      action.clear();
                      setSelected(r);
                      setOperation(null);
                    }}
                  >
                    Ver solicitud
                  </Button>
                ),
              },
            ]}
          />
        </QueryStatus>
      </Card>
      <Dialog
        open={open}
        onClose={() => {
          if (!action.busy) setOpen(false);
        }}
        title="Solicitar un permiso"
        description="Un administrador debe aprobarlo antes de que sea efectivo."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void action.run(async () => {
              await api("/permission-requests", {
                method: "POST",
                body: { permiso: Number(permission) },
              });
              setOpen(false);
              await cache.invalidateQueries();
            }, "Solicitud creada. HTTP 201");
          }}
        >
          <Select
            label="Permiso"
            value={permission}
            onChange={(e) => setPermission(e.target.value)}
          >
            <option value="4">Reservar espacios</option>
            <option value="3">Consultar usuarios</option>
          </Select>
          {action.feedback}
          <div className="dialog-actions">
            <Button loading={action.busy}>Enviar solicitud</Button>
          </div>
        </form>
      </Dialog>
      <Dialog
        open={!!selected}
        onClose={() => {
          if (!action.busy) setSelected(null);
        }}
        title="Detalle de solicitud"
      >
        <dl className="details">
          <dt>Permiso</dt>
          <dd>{selected && permissions[selected.permiso]}</dd>
          <dt>Identificador</dt>
          <dd className="break-word">{selected?.id}</dd>
          <dt>Resolución</dt>
          <dd>{dateTime(selected?.resueltaEn)}</dd>
          <dt>Resuelta por</dt>
          <dd>{selected?.resueltaPorNombre || "Pendiente"}</dd>
          <dt>Motivo de rechazo</dt>
          <dd>{selected?.motivoRechazo || "No corresponde"}</dd>
        </dl>
        {admin && selected?.estado === 1 && (
          <>
            <Field
              label="Motivo de rechazo"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="dialog-actions">
              <Button
                variant="danger"
                disabled={selected.solicitanteId === user?.id || !reason.trim()}
                loading={action.busy}
                onClick={() => setOperation("reject")}
              >
                Rechazar
              </Button>
              <Button
                disabled={selected.solicitanteId === user?.id}
                loading={action.busy}
                onClick={() => setOperation("approve")}
              >
                Aprobar
              </Button>
            </div>
            {operation && (
              <div className="confirmation-inline">
                <p>
                  ¿Confirmas{" "}
                  {operation === "approve" ? "la aprobación" : "el rechazo"} de
                  esta solicitud?
                </p>
                <Button loading={action.busy} onClick={() => void resolve()}>
                  Confirmar decisión
                </Button>
              </div>
            )}
          </>
        )}
        {action.feedback}
      </Dialog>
    </>
  );
}
