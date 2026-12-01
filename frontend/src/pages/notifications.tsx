import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApiQuery } from "../app/queries";
import { api } from "../lib/api";
import { dateTime } from "../lib/dates";
import type { Inbox, Preferences } from "../lib/types";
import {
  Badge,
  Button,
  Card,
  Empty,
  PageHeader,
  QueryStatus,
  SearchField,
  useAction,
} from "../components/ui";
export default function Notifications() {
  const q = useApiQuery<Inbox>(["inbox"], "/notificaciones");
  const prefs = useApiQuery<Preferences>(
    ["preferences"],
    "/notificaciones/preferencias",
  );
  const cache = useQueryClient();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [search, setSearch] = useState("");
  const action = useAction();
  const rows = (q.data?.notificaciones || []).filter(
    (n) =>
      (!onlyUnread || !n.leidaEn) &&
      `${n.asunto} ${n.mensaje}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        eyebrow="TU BANDEJA"
        title="Notificaciones"
        description="Actividad relevante para tu cuenta, sin perder el contexto."
      />
      <Card>
        <div className="toolbar">
          <div>
            <h2>Preferencia de correo</h2>
            <p>
              El canal interno sigue activo aunque deshabilites el correo de
              notificaciones.
            </p>
          </div>
          <QueryStatus
            pending={prefs.isPending}
            error={prefs.error}
            retry={prefs.refetch}
          >
            <Button
              role="switch"
              aria-checked={!!prefs.data?.correoHabilitado}
              variant="secondary"
              loading={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await api("/notificaciones/preferencias", {
                    method: "PUT",
                    body: { correoHabilitado: !prefs.data?.correoHabilitado },
                  });
                  await cache.invalidateQueries();
                }, "Preferencia actualizada.")
              }
            >
              {prefs.data?.correoHabilitado
                ? "Correo habilitado"
                : "Correo deshabilitado"}
            </Button>
          </QueryStatus>
        </div>
        {action.feedback}
      </Card>
      <Card>
        <div className="toolbar">
          <Button
            variant={onlyUnread ? "primary" : "secondary"}
            onClick={() => setOnlyUnread(!onlyUnread)}
          >
            {onlyUnread ? "Solo sin leer" : "Todas"} · {q.data?.noLeidas ?? "—"}{" "}
            sin leer
          </Button>
          <SearchField value={search} onChange={setSearch} />
        </div>
        <QueryStatus pending={q.isPending} error={q.error} retry={q.refetch}>
          {!rows.length ? (
            <Empty
              title="Tu bandeja está al día"
              description="No hay notificaciones que coincidan con este filtro."
            />
          ) : (
            <div className="notification-list">
              {rows.map((n) => (
                <article
                  className={`notification-item ${!n.leidaEn ? "unread" : ""}`}
                  key={n.id}
                >
                  <div>
                    <div className="inline-actions">
                      <h3>{n.asunto}</h3>
                      {!n.leidaEn && <Badge tone="blue">Nueva</Badge>}
                    </div>
                    <p>{n.mensaje}</p>
                    <small>
                      {dateTime(n.creadaEn)}
                      {n.leidaEn && ` · Leída ${dateTime(n.leidaEn)}`}
                    </small>
                  </div>
                  {!n.leidaEn && (
                    <Button
                      variant="ghost"
                      loading={action.busy}
                      onClick={() =>
                        void action.run(async () => {
                          await api(`/notificaciones/${n.id}/leida`, {
                            method: "PATCH",
                          });
                          await cache.invalidateQueries();
                        })
                      }
                    >
                      Marcar como leída
                    </Button>
                  )}
                </article>
              ))}
            </div>
          )}
        </QueryStatus>
      </Card>
    </>
  );
}
