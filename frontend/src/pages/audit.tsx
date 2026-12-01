import { useState } from "react";
import { useApiQuery } from "../app/queries";
import { queryString } from "../lib/api";
import { dateTime } from "../lib/dates";
import { auditDiff } from "../lib/audit";
import type { AuditPage, AuditRecord, ManagedUser } from "../lib/types";
import {
  Badge,
  Button,
  Card,
  CopyId,
  Dialog,
  Field,
  PageHeader,
  Pagination,
  QueryStatus,
  Select,
  Table,
} from "../components/ui";
export default function Audit() {
  const [filters, setFilters] = useState({
    usuarioId: "",
    entidad: "",
    desde: "",
    hasta: "",
  });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [selected, setSelected] = useState<AuditRecord | null>(null);
  const users = useApiQuery<ManagedUser[]>(["audit-users"], "/users");
  const q = useApiQuery<AuditPage>(
    ["audit", applied, page, size],
    `/auditoria?${queryString({ ...applied, pagina: page, tamanoPagina: size })}`,
  );
  return (
    <>
      <PageHeader
        eyebrow="TRAZABILIDAD"
        title="Historial de auditoría"
        description="Registro inmutable de las operaciones sensibles. Consulta exclusiva de administradores."
      />
      <Card>
        <form
          className="filter-grid"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied({ ...filters });
            setPage(1);
          }}
        >
          <Select
            label="Usuario actor"
            value={filters.usuarioId}
            onChange={(e) =>
              setFilters({ ...filters, usuarioId: e.target.value })
            }
          >
            <option value="">Todos los actores</option>
            {users.data?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </Select>
          <Select
            label="Entidad"
            value={filters.entidad}
            onChange={(e) =>
              setFilters({ ...filters, entidad: e.target.value })
            }
          >
            <option value="">Todas las entidades</option>
            {[
              "Usuario",
              "Documento",
              "SolicitudPermiso",
              "TokenAcceso",
              "Espacio",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
          <Field
            label="Desde (día UTC)"
            type="date"
            value={filters.desde}
            onChange={(e) => setFilters({ ...filters, desde: e.target.value })}
          />
          <Field
            label="Hasta, incluido (día UTC)"
            type="date"
            min={filters.desde || undefined}
            value={filters.hasta}
            onChange={(e) => setFilters({ ...filters, hasta: e.target.value })}
          />
          <Select
            label="Registros por página"
            value={size}
            onChange={(e) => {
              setSize(Number(e.target.value));
              setPage(1);
            }}
          >
            {[25, 50, 100].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
          <Button>Aplicar filtros</Button>
        </form>
        <p className="muted">
          El filtro hasta incluye el día UTC completo. Las fechas de los eventos
          se muestran en Santo Domingo.
        </p>
      </Card>
      <Card>
        <QueryStatus pending={q.isPending} error={q.error} retry={q.refetch}>
          <Table
            rows={q.data?.registros || []}
            rowKey={(r) => r.id}
            label="Registros de auditoría"
            columns={[
              {
                label: "Evento",
                render: (r) => (
                  <>
                    <strong>{r.accion}</strong>
                    <small className="block muted">{r.entidad}</small>
                  </>
                ),
              },
              {
                label: "Actor",
                render: (r) => (
                  <span>
                    {users.data?.find((u) => u.id === r.actorId)?.nombre || (
                      <CopyId id={r.actorId} />
                    )}
                  </span>
                ),
              },
              { label: "Fecha", render: (r) => dateTime(r.fechaUtc) },
              { label: "Entidad", render: (r) => <CopyId id={r.entidadId} /> },
              {
                label: "Detalle",
                render: (r) => (
                  <Button variant="ghost" onClick={() => setSelected(r)}>
                    Comparar valores
                  </Button>
                ),
              },
            ]}
          />
          <Pagination
            page={page}
            size={size}
            total={q.data?.total || 0}
            onChange={setPage}
          />
        </QueryStatus>
      </Card>
      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Detalle del evento"
        description={
          selected ? `${selected.accion} · ${dateTime(selected.fechaUtc)}` : ""
        }
        className="dialog-wide"
      >
        {selected && (
          <>
            <dl className="details">
              <dt>Registro</dt>
              <dd>
                <CopyId id={selected.id} />
              </dd>
              <dt>Actor</dt>
              <dd>
                <CopyId id={selected.actorId} />
              </dd>
              <dt>Entidad</dt>
              <dd>
                {selected.entidad} · {selected.entidadId}
              </dd>
            </dl>
            <Table
              rows={auditDiff(selected.valorAnterior, selected.valorNuevo)}
              rowKey={(r) => r.key}
              label="Valores anteriores y nuevos"
              columns={[
                { label: "Campo", render: (r) => <strong>{r.key}</strong> },
                {
                  label: "Anterior",
                  render: (r) => (
                    <span className={r.changed ? "diff-old" : ""}>
                      {r.before}
                    </span>
                  ),
                },
                {
                  label: "Nuevo",
                  render: (r) => (
                    <span className={r.changed ? "diff-new" : ""}>
                      {r.after}
                    </span>
                  ),
                },
              ]}
            />
            <p className="muted">
              Solo lectura. No existen acciones para modificar o eliminar el
              historial.
            </p>
          </>
        )}
      </Dialog>
    </>
  );
}
