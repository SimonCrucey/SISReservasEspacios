import { useState } from "react";
import { useAuth } from "../app/auth";
import { useApiQuery } from "../app/queries";
import { calendarRange, monthRange, number } from "../lib/dates";
import { queryString } from "../lib/api";
import type { RequestReport, BookingReport } from "../lib/types";
import { bookingStates } from "../lib/types";
import { HoursChart, StatusChart } from "../components/charts";
import {
  Alert,
  Button,
  Card,
  Field,
  PageHeader,
  QueryStatus,
  StateBadge,
  Table,
} from "../components/ui";
export default function Reports() {
  const { user } = useAuth();
  const [dates, setDates] = useState(monthRange);
  const [range, setRange] = useState(() => calendarRange(dates.from, dates.to));
  const [error, setError] = useState("");
  const suffix = queryString(range);
  const requests = useApiQuery<RequestReport>(
    ["report-requests", range],
    `/reportes/solicitudes?${suffix}`,
  );
  const bookings = useApiQuery<BookingReport>(
    ["report-bookings", range],
    `/reportes/reservas?${suffix}`,
  );
  const grouped = Object.values(
    (bookings.data?.grupos || []).reduce<
      Record<number, { name: string; hours: number }>
    >((acc, g) => {
      acc[g.espacioId] ??= { name: g.espacio, hours: 0 };
      acc[g.espacioId].hours += g.horas;
      return acc;
    }, {}),
  );
  return (
    <>
      <PageHeader
        eyebrow="ANÁLISIS REAL"
        title="Reportes"
        description={
          user?.rol === "Administrador"
            ? "Vista global del sistema. Los filtros de calendario se interpretan en UTC."
            : "Tus datos personales. Los filtros de calendario se interpretan en UTC."
        }
      />
      <Card>
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              setRange(calendarRange(dates.from, dates.to));
              setError("");
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <Field
            label="Desde (día UTC)"
            type="date"
            required
            value={dates.from}
            onChange={(e) => setDates({ ...dates, from: e.target.value })}
          />
          <Field
            label="Hasta, incluido (día UTC)"
            type="date"
            required
            value={dates.to}
            onChange={(e) => setDates({ ...dates, to: e.target.value })}
          />
          <Button>Aplicar rango</Button>
        </form>
        <p className="muted">
          Se incluye todo el último día; el límite final enviado es la
          medianoche UTC del día siguiente.
        </p>
        {error && <Alert>{error}</Alert>}
      </Card>
      <div className="dashboard-grid">
        <Card>
          <h2>Solicitudes por estado</h2>
          <QueryStatus
            pending={requests.isPending}
            error={requests.error}
            retry={requests.refetch}
          >
            {requests.data && (
              <>
                <p className="metric-value">{number(requests.data.total)}</p>
                <StatusChart
                  data={requests.data.grupos.map((g) => ({
                    name: (
                      {
                        1: "Pendiente",
                        2: "Aprobada",
                        3: "Rechazada",
                        4: "Aplicada",
                      } as Record<number, string>
                    )[g.estado],
                    value: g.total,
                  }))}
                />
              </>
            )}
          </QueryStatus>
        </Card>
        <Card>
          <h2>Horas por espacio</h2>
          <QueryStatus
            pending={bookings.isPending}
            error={bookings.error}
            retry={bookings.refetch}
          >
            {bookings.data && (
              <>
                <p className="metric-value">
                  {number(bookings.data.totalHoras)} <small>horas</small>
                </p>
                <p>
                  {number(bookings.data.totalReservas)} reservas intersectan el
                  intervalo
                </p>
                <HoursChart
                  data={grouped.map((g) => ({ name: g.name, horas: g.hours }))}
                />
              </>
            )}
          </QueryStatus>
        </Card>
      </div>
      <Card>
        <h2>Desglose de reservas</h2>
        <QueryStatus
          pending={bookings.isPending}
          error={bookings.error}
          retry={bookings.refetch}
        >
          <Table
            rows={bookings.data?.grupos || []}
            rowKey={(r) => `${r.espacioId}-${r.estado}`}
            label="Reservas agregadas"
            columns={[
              { label: "Espacio", render: (r) => r.espacio },
              {
                label: "Estado",
                render: (r) => <StateBadge state={r.estado} />,
              },
              { label: "Reservas", render: (r) => number(r.reservas) },
              { label: "Horas", render: (r) => number(r.horas) },
            ]}
          />
        </QueryStatus>
      </Card>
    </>
  );
}
