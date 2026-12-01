import { useQuery, useQueryClient, useIsFetching } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ArrowRight,
  Plus,
  CalendarDays,
  Users,
  Bell,
  Clock3,
  FileText,
  ShieldCheck,
  Layers,
  RefreshCw,
  Building2,
} from "lucide-react";
import { useAuth } from "../app/auth";
import { useApiQuery } from "../app/queries";
import { api, queryString } from "../lib/api";
import {
  calendarRange,
  dateTime,
  localDay,
  monthRange,
  number,
  shortDate,
} from "../lib/dates";
import type {
  AuditPage,
  Booking,
  BookingReport,
  DocumentItem,
  Inbox,
  ManagedUser,
  PermissionRequest,
  RequestReport,
  Space,
} from "../lib/types";
import { requestStates } from "../lib/types";
import {
  Badge,
  Button,
  Card,
  CopyId,
  Empty,
  PageHeader,
  QueryStatus,
  SectionTitle,
  Skeleton,
  StateBadge,
  Table,
} from "../components/ui";
import { StatusChart, TrendChart } from "../components/charts";
const actionNames: Record<string, string> = {
  AprobarSolicitud: "Solicitud aprobada",
  RechazarSolicitud: "Solicitud rechazada",
  SubirDocumento: "Documento incorporado",
  EliminarDocumento: "Documento eliminado",
  CambiarRol: "Rol actualizado",
  DesactivarUsuario: "Usuario desactivado",
  ReactivarUsuario: "Usuario reactivado",
  RestablecerPassword: "Contraseña restablecida",
  IniciarRestablecimiento: "Restablecimiento solicitado",
  CambiarPassword: "Contraseña actualizada",
};
function Metric({
  title,
  value,
  caption,
  icon: Icon,
  tone = "blue",
  link,
}: {
  title: string;
  value: string | number | undefined;
  caption: string;
  icon: typeof CalendarDays;
  tone?: string;
  link: string;
}) {
  return (
    <Link to={link} className="metric-card">
      <div className="metric-top">
        <span>{title}</span>
        <span className={`metric-icon tone-${tone}`}>
          <Icon size={18} />
        </span>
      </div>
      <strong className="metric-value">
        {value === undefined ? (
          <span className="skeleton metric-skeleton" />
        ) : (
          value
        )}
      </strong>
      <div className="metric-bottom">
        <span>{caption}</span>
        <ArrowUpRight size={15} />
      </div>
    </Link>
  );
}
export default function Dashboard() {
  const { user } = useAuth();
  const admin = user?.rol === "Administrador";
  const cache = useQueryClient();
  const fetching = useIsFetching();
  const bookings = useApiQuery<Booking[]>(["bookings"], "/reservas/mine");
  const spaces = useApiQuery<Space[]>(["spaces"], "/reservas/espacios");
  const docs = useApiQuery<DocumentItem[]>(["documents"], "/documentos");
  const inbox = useApiQuery<Inbox>(["inbox"], "/notificaciones");
  const pending = useApiQuery<PermissionRequest[]>(
    ["pending"],
    "/permission-requests/pending",
    { enabled: admin },
  );
  const users = useApiQuery<ManagedUser[]>(["users"], "/users", {
    enabled: admin,
  });
  const activity = useApiQuery<AuditPage>(
    ["audit-recent"],
    "/auditoria?tamanoPagina=5",
    { enabled: admin },
  );
  const month = monthRange();
  const range = calendarRange(month.from, month.to);
  const q = queryString(range);
  const requests = useApiQuery<RequestReport>(
    ["requests-report", range],
    `/reportes/solicitudes?${q}`,
  );
  const report = useApiQuery<BookingReport>(
    ["bookings-report", range],
    `/reportes/reservas?${q}`,
    { enabled: admin },
  );
  const trend = useQuery({
    queryKey: [
      user?.id,
      "request-trend",
      new Date().toISOString().slice(0, 10),
    ],
    queryFn: async ({ signal }) =>
      Promise.all(
        Array.from({ length: 7 }, async (_, i) => {
          const d = new Date();
          d.setUTCDate(d.getUTCDate() - 6 + i);
          const day = d.toISOString().slice(0, 10);
          const period = calendarRange(day, day);
          const r = await api<RequestReport>(
            `/reportes/solicitudes?${queryString(period)}`,
            { signal },
          );
          return {
            label: new Intl.DateTimeFormat("es-DO", {
              weekday: "short",
              timeZone: "UTC",
            }).format(d),
            total: r.total,
          };
        }),
      ),
    enabled: !!user,
  });
  const active = bookings.data?.filter((b) => b.estado === 1 || b.estado === 2);
  const next = active
    ?.filter((b) => new Date(b.fechaInicio).getTime() > Date.now())
    .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))[0];
  return (
    <>
      <PageHeader
        eyebrow={admin ? "VISTA ADMINISTRATIVA" : "TU ESPACIO DE TRABAJO"}
        title={`Hola, ${user?.nombre.split(" ")[0]}.`}
        description={
          admin
            ? "Una mirada clara a tu operación. Todo lo importante, en un solo lugar."
            : "Tus espacios, tus planes y lo que viene. Vamos a organizarlo."
        }
        actions={
          <>
            <Button
              variant="secondary"
              loading={fetching > 0}
              onClick={() => void cache.invalidateQueries()}
            >
              <RefreshCw size={15} />
              Actualizar
            </Button>
            <Link to="/reservas?nueva=1" className="button button-primary">
              <Plus size={17} />
              Nueva reserva
            </Link>
          </>
        }
      />
      <div className="overview-heading">
        <span className="period-pill">
          <CalendarDays size={14} />
          {new Intl.DateTimeFormat("es-DO", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(new Date())}
        </span>
        <span className="scope-note">
          {admin
            ? "Reportes generales · actividad personal en la bandeja"
            : "Información de tu cuenta"}
        </span>
      </div>
      <div className="metrics-grid">
        {admin ? (
          <>
            <Metric
              title="Reservas en el periodo"
              value={report.data?.totalReservas}
              caption="Demanda vigente y realizada"
              icon={CalendarDays}
              link="/reportes"
            />
            <Metric
              title="Solicitudes pendientes"
              value={pending.data?.length}
              caption="Esperando una resolución"
              icon={ShieldCheck}
              tone="amber"
              link="/permisos"
            />
            <Metric
              title="Usuarios activos"
              value={users.data?.filter((u) => u.activo).length}
              caption="En tu espacio de trabajo"
              icon={Users}
              tone="purple"
              link="/usuarios"
            />
            <Metric
              title="Sin leer"
              value={inbox.data?.noLeidas}
              caption="En tu bandeja personal"
              icon={Bell}
              tone="teal"
              link="/notificaciones"
            />
          </>
        ) : (
          <>
            <Metric
              title="Reservas activas"
              value={active?.length}
              caption="Pendientes y confirmadas"
              icon={CalendarDays}
              link="/reservas"
            />
            <Metric
              title="Tu próximo plan"
              value={
                bookings.data
                  ? next
                    ? shortDate(next.fechaInicio)
                    : "Sin planes"
                  : undefined
              }
              caption={
                next ? dateTime(next.fechaInicio) : "Tu agenda está abierta"
              }
              icon={Clock3}
              tone="purple"
              link="/reservas"
            />
            <Metric
              title="Documentos"
              value={docs.data?.length}
              caption="Siempre a mano"
              icon={FileText}
              tone="teal"
              link="/documentos"
            />
            <Metric
              title="Sin leer"
              value={inbox.data?.noLeidas}
              caption="En tu bandeja personal"
              icon={Bell}
              tone="amber"
              link="/notificaciones"
            />
          </>
        )}
      </div>
      {(report.error || pending.error || users.error || docs.error) && (
        <QueryStatus
          pending={false}
          error={report.error || pending.error || users.error || docs.error}
          retry={() => cache.invalidateQueries()}
        >
          <></>
        </QueryStatus>
      )}
      <div className="dashboard-charts">
        <Card>
          <SectionTitle
            title="Movimiento de solicitudes"
            description={`${admin ? "Todas las cuentas" : "Tu cuenta"} · últimos 7 días UTC`}
            action={<Badge tone="blue">Datos reales</Badge>}
          />
          <QueryStatus
            pending={trend.isPending}
            error={trend.error}
            retry={() => trend.refetch()}
          >
            {trend.data && <TrendChart data={trend.data} />}
          </QueryStatus>
        </Card>
        <Card>
          <SectionTitle
            title="Solicitudes por estado"
            description={`${admin ? "General" : "Personal"} · mes actual (UTC)`}
          />
          <QueryStatus
            pending={requests.isPending}
            error={requests.error}
            retry={() => requests.refetch()}
          >
            {requests.data && (
              <StatusChart
                data={requests.data.grupos.map((g) => ({
                  name: requestStates[g.estado],
                  value: g.total,
                }))}
              />
            )}
          </QueryStatus>
        </Card>
      </div>
      <div className="dashboard-bottom">
        <Card>
          <SectionTitle
            title="Tu agenda"
            description="Próximas reservas de tu cuenta"
            action={
              <Link to="/reservas" className="text-link">
                Ver agenda <ArrowUpRight size={14} />
              </Link>
            }
          />
          <QueryStatus
            pending={bookings.isPending}
            error={bookings.error}
            retry={() => bookings.refetch()}
          >
            <Table
              label="Próximas reservas propias"
              rowKey={(r) => r.id}
              rows={(active || [])
                .filter((r) => new Date(r.fechaFin).getTime() >= Date.now())
                .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))
                .slice(0, 5)}
              empty={
                <Empty
                  title="Tu próximo plan empieza aquí"
                  description="Explora los espacios y encuentra un horario para ti."
                  action={
                    <Link to="/espacios" className="button button-secondary">
                      Explorar espacios <ArrowRight size={15} />
                    </Link>
                  }
                />
              }
              columns={[
                { label: "Reserva", render: (r) => <CopyId id={r.id} /> },
                {
                  label: "Espacio",
                  render: (r) => (
                    <span className="cell-title">
                      {spaces.data?.find((s) => s.id === r.espacioId)?.nombre ||
                        `Espacio #${r.espacioId}`}
                    </span>
                  ),
                },
                { label: "Inicio", render: (r) => dateTime(r.fechaInicio) },
                {
                  label: "Estado",
                  render: (r) => <StateBadge state={r.estado} />,
                },
              ]}
            />
          </QueryStatus>
        </Card>
        <Card>
          <SectionTitle
            title={admin ? "Actividad reciente" : "Tus novedades"}
            description={
              admin
                ? "Últimos registros de la operación"
                : "Lo que necesitas saber"
            }
            action={
              <Link
                to={admin ? "/auditoria" : "/notificaciones"}
                className="text-link"
              >
                Ver todo <ArrowUpRight size={14} />
              </Link>
            }
          />
          <QueryStatus
            pending={admin ? activity.isPending : inbox.isPending}
            error={admin ? activity.error : inbox.error}
            retry={() => (admin ? activity.refetch() : inbox.refetch())}
          >
            {admin ? (
              <div className="activity-list">
                {activity.data?.registros.length ? (
                  activity.data.registros.map((a) => (
                    <div key={a.id} className="activity-item">
                      <span className="activity-icon">
                        <Layers size={16} />
                      </span>
                      <div>
                        <strong>{actionNames[a.accion] || a.accion}</strong>
                        <span>
                          {a.entidad} · {dateTime(a.fechaUtc)}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <Empty
                    title="Sin actividad todavía"
                    description="Las operaciones auditadas aparecerán aquí."
                  />
                )}
              </div>
            ) : (
              <div className="activity-list">
                {inbox.data?.notificaciones.length ? (
                  inbox.data.notificaciones.slice(0, 5).map((n) => (
                    <Link
                      key={n.id}
                      to="/notificaciones"
                      className="activity-item"
                    >
                      <span className="activity-icon">
                        <Bell size={16} />
                      </span>
                      <div>
                        <strong>{n.asunto}</strong>
                        <span>{dateTime(n.creadaEn)}</span>
                      </div>
                      {!n.leidaEn && <i className="unread-dot" />}
                    </Link>
                  ))
                ) : (
                  <Empty
                    title="Estás al día"
                    description="Tus nuevas notificaciones aparecerán aquí."
                  />
                )}
              </div>
            )}
          </QueryStatus>
        </Card>
      </div>
      <Link to="/espacios" className="explore-banner">
        <span className="explore-icon">
          <Building2 size={24} />
        </span>
        <div>
          <strong>Un lugar para cada idea.</strong>
          <p>
            Consulta los espacios disponibles y encuentra tu próximo horario.
          </p>
        </div>
        <span className="button button-secondary">
          Explorar espacios <ArrowUpRight size={16} />
        </span>
      </Link>
    </>
  );
}
