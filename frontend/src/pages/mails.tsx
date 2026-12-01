import { useState } from "react";
import { useApiQuery } from "../app/queries";
import { dateTime } from "../lib/dates";
import type { MailPage, Mail } from "../lib/types";
import {
  Button,
  Card,
  Dialog,
  PageHeader,
  Pagination,
  QueryStatus,
  SearchField,
  Select,
  StateBadge,
  Table,
} from "../components/ui";
export default function Mails() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const [selected, setSelected] = useState<Mail | null>(null);
  const q = useApiQuery<MailPage>(["mails", page], `/correos?pagina=${page}`);
  const rows = (q.data?.correos || []).filter(
    (m) =>
      (!state || m.estado === Number(state)) &&
      m.destinatario.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        eyebrow="ENTREGA ASÍNCRONA"
        title="Cola de correos"
        description="Estado de procesamiento, intentos y errores disponibles. Los cuerpos y códigos no se consultan desde este panel."
        actions={
          <Button
            variant="secondary"
            loading={q.isFetching}
            onClick={() => void q.refetch()}
          >
            Actualizar
          </Button>
        }
      />
      <Card>
        <div className="toolbar">
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder="Buscar destinatario en esta página"
          />
          <Select
            label="Estado en esta página"
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="1">Pendiente</option>
            <option value="2">Enviado</option>
            <option value="3">Fallido</option>
          </Select>
        </div>
        <QueryStatus pending={q.isPending} error={q.error} retry={q.refetch}>
          <Table
            rows={rows}
            rowKey={(m) => m.id}
            label="Cola de correos"
            columns={[
              {
                label: "Destinatario",
                render: (m) => <strong>{m.destinatario}</strong>,
              },
              {
                label: "Estado",
                render: (m) => <StateBadge kind="mail" state={m.estado} />,
              },
              { label: "Intentos", render: (m) => m.intentos },
              { label: "Creado", render: (m) => dateTime(m.creadoEn) },
              { label: "Enviado", render: (m) => dateTime(m.enviadoEn) },
              {
                label: "Detalle",
                render: (m) => (
                  <Button variant="ghost" onClick={() => setSelected(m)}>
                    Ver procesamiento
                  </Button>
                ),
              },
            ]}
          />
          <Pagination
            page={page}
            size={100}
            total={q.data?.total || 0}
            onChange={setPage}
          />
        </QueryStatus>
      </Card>
      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Procesamiento del correo"
      >
        <dl className="details">
          <dt>Estado</dt>
          <dd>
            {selected && <StateBadge kind="mail" state={selected.estado} />}
          </dd>
          <dt>Último intento</dt>
          <dd>{dateTime(selected?.ultimoIntentoEn)}</dd>
          <dt>Intentos</dt>
          <dd>{selected?.intentos}</dd>
          <dt>Último error</dt>
          <dd className="break-word">
            {selected?.ultimoError
              ? "No se pudo entregar el mensaje en el último intento. El servidor conserva el diagnóstico técnico y gestiona los reintentos."
              : "Sin error registrado"}
          </dd>
        </dl>
        <p className="muted">
          Los reintentos se gestionan en el servidor. El panel es de consulta.
        </p>
      </Dialog>
    </>
  );
}
