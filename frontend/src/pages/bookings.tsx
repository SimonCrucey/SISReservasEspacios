import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutList,
  Plus,
  X,
} from "lucide-react";
import { useAuth } from "../app/auth";
import { useApiQuery } from "../app/queries";
import { api, queryString } from "../lib/api";
import {
  dateTime,
  localDay,
  localInput,
  validInterval,
  toUtc,
  intervalIncludesDay,
  calendarRange,
} from "../lib/dates";
import type {
  Booking,
  BookingDetail,
  Space,
  PageResult,
  ManagedUser,
} from "../lib/types";
import { bookingStates } from "../lib/types";
import {
  Alert,
  Badge,
  Button,
  Card,
  Confirm,
  CopyId,
  Dialog,
  Empty,
  Field,
  IconButton,
  PageHeader,
  QueryStatus,
  SearchField,
  SectionTitle,
  Select,
  StateBadge,
  Table,
  useAction,
  cx,
  Pagination,
} from "../components/ui";
const calendarLabel = (
  day: string,
  options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "long",
    year: "numeric",
  },
) =>
  new Intl.DateTimeFormat("es-DO", { ...options, timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
export default function Bookings() {
  const { user } = useAuth();
  const admin = user?.rol === "Administrador";
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const query = useApiQuery<Booking[]>(["bookings"], "/reservas/mine");
  const spaces = useApiQuery<Space[]>(["spaces"], "/reservas/espacios");
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const today = localDay(new Date());
  const [scope, setScope] = useState("mine");
  const [globalPage, setGlobalPage] = useState(1);
  const [owner, setOwner] = useState("");
  const [filterSpace, setFilterSpace] = useState("");
  const [filterStart, setFilterStart] = useState("");
  const [filterEnd, setFilterEnd] = useState("");
  const [detail, setDetail] = useState<BookingDetail | null>(null);
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [state, setState] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(params.get("nueva") === "1");
  const [space, setSpace] = useState(params.get("espacio") || "");
  const [start, setStart] = useState(
    params.get("inicio") || localInput(new Date(Date.now() + 3600000)),
  );
  const [end, setEnd] = useState(
    params.get("fin") || localInput(new Date(Date.now() + 7200000)),
  );
  const action = useAction();
  const globalUsers = useApiQuery<ManagedUser[]>(["global-users"], "/users", {
    enabled: admin && scope === "all",
  });
  const bounds = useMemo(() => {
    if (view !== "calendar") return {};
    const first = `${month}-01`;
    const endMonth = new Date(`${first}T12:00:00Z`);
    endMonth.setUTCMonth(endMonth.getUTCMonth() + 1);
    return {
      inicio: toUtc(`${first}T00:00`),
      fin: toUtc(`${endMonth.toISOString().slice(0, 10)}T00:00`),
    };
  }, [month, view]);
  let dateError: Error | null = null;
  let dateFilters: { inicio?: string; fin?: string } = { ...bounds };
  try {
    if (filterStart) dateFilters.inicio = toUtc(`${filterStart}T00:00`);
    if (filterEnd)
      dateFilters.fin = toUtc(
        `${calendarRange(filterEnd, filterEnd).fin.slice(0, 10)}T00:00`,
      );
    if (
      dateFilters.inicio &&
      dateFilters.fin &&
      dateFilters.inicio >= dateFilters.fin
    )
      throw new Error("El rango de fechas es inválido.");
  } catch (e) {
    dateError = e as Error;
  }
  const filters = {
    ...dateFilters,
    espacioId: filterSpace,
    usuarioId: owner,
    estado: state,
    busqueda: search,
    pagina: globalPage,
    tamanoPagina: 50,
  };
  const global = useApiQuery<PageResult<BookingDetail>>(
    ["global-bookings", filters],
    `/reservas?${queryString(filters)}`,
    { enabled: admin && scope === "all" },
  );
  const source =
    scope === "all"
      ? {
          ...global,
          isPending: global.isPending && !dateError,
          error: dateError || global.error,
          data: global.data?.registros,
        }
      : query;
  const [confirm, setConfirm] = useState<{
    id: number;
    op: "confirmar" | "cancelar";
  } | null>(null);
  const [manual, setManual] = useState<Booking | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const spaceName = (id: number) =>
    spaces.data?.find((s) => s.id === id)?.nombre ||
    global.data?.registros.find((r) => r.espacioId === id)?.espacio ||
    `Espacio #${id}`;
  const rows =
    scope === "all"
      ? source.data || []
      : (source.data || []).filter(
          (r) =>
            (scope === "all" || !state || String(r.estado) === state) &&
            `${r.id} ${spaceName(r.espacioId)} ${scope === "all" ? (r as BookingDetail).usuario : ""}`
              .toLocaleLowerCase("es")
              .includes(search.toLocaleLowerCase("es")),
        );
  const days = useMemo(() => {
    const d = new Date(`${month}-01T12:00:00Z`);
    const offset = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - offset);
    return Array.from({ length: 42 }, (_, i) => {
      const day = new Date(d);
      day.setUTCDate(day.getUTCDate() + i);
      return day.toISOString().slice(0, 10);
    });
  }, [month]);
  const forDay = (day: string) =>
    rows
      .filter((r) => intervalIncludesDay(r.fechaInicio, r.fechaFin, day))
      .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio));
  function close() {
    if (action.busy) return;
    setOpen(false);
    setParams({}, { replace: true });
    action.clear();
  }
  function newBooking() {
    setOpen(true);
    action.clear();
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    const ok = await action.run(async () => {
      const interval = validInterval(start, end);
      if (!space) throw new Error("Selecciona un espacio.");
      await api("/reservas", {
        method: "POST",
        body: { espacioId: Number(space), ...interval },
      });
      setOpen(false);
      setParams({}, { replace: true });
      await cache.invalidateQueries();
    }, "Reserva creada · HTTP 201.");
  }
  async function transition() {
    if (!confirm) return;
    const op = confirm;
    const ok = await action.run(
      async () => {
        const result = await api<Booking>(`/reservas/${op.id}/${op.op}`, {
          method: "POST",
        });
        setManual(result);
        setConfirm(null);
        await cache.invalidateQueries();
      },
      `Reserva ${op.op === "confirmar" ? "confirmada" : "cancelada"} · HTTP 200.`,
    );
  }
  function move(delta: number) {
    const d = new Date(`${month}-01T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + delta);
    setMonth(d.toISOString().slice(0, 7));
    setGlobalPage(1);
    setSelected(`${d.toISOString().slice(0, 7)}-01`);
  }
  function key(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[
      e.key
    ];
    if (step !== undefined) {
      e.preventDefault();
      const next = Math.min(41, Math.max(0, i + step));
      setSelected(days[next]);
      grid.current
        ?.querySelector<HTMLButtonElement>(`button[data-date="${days[next]}"]`)
        ?.focus();
    }
  }
  const controls = (r: Booking) => (
    <div className="row-actions">
      <Button
        variant="ghost"
        onClick={() =>
          void action.run(async () =>
            setDetail(await api<BookingDetail>(`/reservas/${r.id}`)),
          )
        }
      >
        Detalles
      </Button>
      {admin && r.estado === 1 && (
        <Button
          variant="ghost"
          onClick={() => setConfirm({ id: r.id, op: "confirmar" })}
        >
          <Check size={14} />
          Confirmar
        </Button>
      )}
      {(r.estado === 1 || r.estado === 2) && (
        <Button
          variant="ghost"
          onClick={() => setConfirm({ id: r.id, op: "cancelar" })}
        >
          <X size={14} />
          Cancelar
        </Button>
      )}
      {(r.estado === 3 || r.estado === 4) && (
        <span className="muted">Sin acciones</span>
      )}
    </div>
  );
  return (
    <>
      <PageHeader
        eyebrow="UN PLAN BIEN ORGANIZADO"
        title={
          scope === "all"
            ? "Calendario global de reservas"
            : "Tu agenda, en orden."
        }
        description={
          scope === "all"
            ? "Consulta administrativa paginada de todas las cuentas. Horarios de Santo Domingo."
            : "Consulta y gestiona las reservas de tu cuenta. Horarios de Santo Domingo."
        }
        actions={
          <Button onClick={newBooking}>
            <Plus size={17} />
            Nueva reserva
          </Button>
        }
      />
      {admin && (
        <div
          className="filter-tabs"
          role="group"
          aria-label="Alcance de reservas"
        >
          <button
            className={cx(scope === "mine" && "selected")}
            onClick={() => {
              setScope("mine");
              setGlobalPage(1);
            }}
          >
            Mis reservas
          </button>
          <button
            className={cx(scope === "all" && "selected")}
            onClick={() => {
              setScope("all");
              setGlobalPage(1);
            }}
          >
            Todas las reservas
          </button>
        </div>
      )}
      {scope === "all" && (
        <Card>
          <div className="filter-grid">
            <Select
              label="Filtrar por propietario"
              value={owner}
              onChange={(e) => {
                setOwner(e.target.value);
                setGlobalPage(1);
              }}
            >
              <option value="">Todos los usuarios</option>
              {globalUsers.data?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre}
                </option>
              ))}
            </Select>
            <Select
              label="Filtrar por espacio"
              value={filterSpace}
              onChange={(e) => {
                setFilterSpace(e.target.value);
                setGlobalPage(1);
              }}
            >
              <option value="">Todos los espacios</option>
              {spaces.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </Select>
            <Field
              label="ID de espacio (incluye inactivos)"
              type="number"
              min={1}
              value={filterSpace}
              onChange={(e) => {
                setFilterSpace(e.target.value);
                setGlobalPage(1);
              }}
              hint="Puedes indicar un ID histórico aunque no figure en el selector de activos."
            />
            <Field
              label="Desde (día del recinto)"
              type="date"
              max="9999-12-30"
              value={filterStart}
              onChange={(e) => {
                setFilterStart(e.target.value);
                setGlobalPage(1);
              }}
            />
            <Field
              label="Hasta, incluido (día del recinto)"
              type="date"
              min={filterStart || undefined}
              max="9999-12-30"
              value={filterEnd}
              onChange={(e) => {
                setFilterEnd(e.target.value);
                setGlobalPage(1);
              }}
            />
          </div>
          <p className="muted">
            {view === "calendar"
              ? "El calendario está limitado al mes visible salvo que indiques otro rango. "
              : ""}
            Paginación del servidor: se muestran hasta 50 reservas por página,
            también en el calendario. No se descargan todas las reservas.
          </p>
          <Pagination
            page={globalPage}
            size={50}
            total={global.data?.total || 0}
            onChange={setGlobalPage}
          />
        </Card>
      )}
      {!open && !confirm && action.feedback}
      <div className="toolbar">
        <div
          className="filter-tabs"
          role="group"
          aria-label="Vista de reservas"
        >
          <button
            className={cx(view === "calendar" && "selected")}
            aria-pressed={view === "calendar"}
            onClick={() => setView("calendar")}
          >
            <CalendarDays size={16} />
            Calendario
          </button>
          <button
            className={cx(view === "list" && "selected")}
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <LayoutList size={16} />
            Listado
          </button>
        </div>
        <div className="toolbar-right">
          <SearchField
            value={search}
            onChange={(v) => {
              setSearch(v);
              setGlobalPage(1);
            }}
            label="Buscar reservas"
            placeholder="Buscar por ID o espacio…"
          />
          <select
            aria-label="Filtrar estado de reservas"
            value={state}
            onChange={(e) => {
              setState(e.target.value);
              setGlobalPage(1);
            }}
          >
            <option value="">Todos los estados</option>
            {Object.entries(bookingStates).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      <QueryStatus
        pending={source.isPending}
        error={source.error}
        retry={() => source.refetch()}
      >
        {view === "calendar" ? (
          <div className="calendar-layout">
            <Card className="calendar-card">
              <SectionTitle
                title={calendarLabel(`${month}-01`, {
                  month: "long",
                  year: "numeric",
                })}
                action={
                  <div className="calendar-controls">
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setMonth(today.slice(0, 7));
                        setGlobalPage(1);
                        setSelected(today);
                      }}
                    >
                      Hoy
                    </Button>
                    <IconButton label="Mes anterior" onClick={() => move(-1)}>
                      <ChevronLeft size={18} />
                    </IconButton>
                    <IconButton label="Mes siguiente" onClick={() => move(1)}>
                      <ChevronRight size={18} />
                    </IconButton>
                  </div>
                }
              />
              <div className="weekdays">
                {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div
                ref={grid}
                className="calendar-grid"
                role="grid"
                aria-label={
                  scope === "all"
                    ? "Calendario global de reservas"
                    : "Calendario de reservas propias"
                }
              >
                {Array.from({ length: 6 }, (_, week) => (
                  <div className="calendar-week" role="row" key={week}>
                    {days.slice(week * 7, week * 7 + 7).map((day, index) => {
                      const list = forDay(day);
                      return (
                        <div
                          role="gridcell"
                          aria-selected={selected === day}
                          key={day}
                        >
                          <button
                            data-date={day}
                            className={cx(
                              "calendar-day",
                              day.slice(0, 7) !== month && "other-month",
                              day === today && "today",
                              selected === day && "selected-day",
                            )}
                            aria-label={`${calendarLabel(day)}${list.length ? `, ${list.length} reservas` : ""}`}
                            tabIndex={selected === day ? 0 : -1}
                            onKeyDown={(e) => key(e, week * 7 + index)}
                            onClick={() => setSelected(day)}
                          >
                            <span>{Number(day.slice(-2))}</span>
                            <div className="day-indicators">
                              {list.slice(0, 3).map((r) => (
                                <i
                                  key={r.id}
                                  className={`state-dot state-${r.estado}`}
                                />
                              ))}
                              {list.length > 3 && (
                                <small>+{list.length - 3}</small>
                              )}
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="calendar-legend">
                <span>
                  <i className="state-dot state-1" />
                  Pendiente
                </span>
                <span>
                  <i className="state-dot state-2" />
                  Confirmada
                </span>
                <span>
                  <i className="state-dot state-3" />
                  Cancelada
                </span>
                <span>
                  <i className="state-dot state-4" />
                  Completada
                </span>
              </div>
            </Card>
            <Card className="day-agenda">
              <SectionTitle
                title={calendarLabel(selected, {
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                })}
                description={`${forDay(selected).length} reservas en tu agenda`}
              />
              {forDay(selected).length ? (
                forDay(selected).map((r) => (
                  <article className="agenda-event" key={r.id}>
                    <div>
                      <StateBadge state={r.estado} />
                      <CopyId id={r.id} />
                    </div>
                    <h3>{spaceName(r.espacioId)}</h3>
                    {scope === "all" && (
                      <p className="booking-owner">
                        {(r as BookingDetail).usuario}
                      </p>
                    )}
                    <p>
                      {dateTime(r.fechaInicio)}
                      <br />a {dateTime(r.fechaFin)}
                    </p>
                    {controls(r)}
                  </article>
                ))
              ) : (
                <Empty
                  title="Un día con espacio"
                  description="No tienes reservas para la fecha seleccionada."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setStart(
                          selected > today
                            ? `${selected}T09:00`
                            : localInput(new Date(Date.now() + 3600000)),
                        );
                        setEnd(
                          selected > today
                            ? `${selected}T10:00`
                            : localInput(new Date(Date.now() + 7200000)),
                        );
                        newBooking();
                      }}
                    >
                      <Plus size={15} />
                      Crear una reserva
                    </Button>
                  }
                />
              )}
            </Card>
          </div>
        ) : (
          <Card>
            <Table
              label={scope === "all" ? "Reservas globales" : "Reservas propias"}
              rows={rows}
              rowKey={(r) => r.id}
              empty={
                <Empty
                  title="Sin reservas para mostrar"
                  description="Cambia los filtros o crea tu próximo plan."
                  action={
                    <Button onClick={newBooking}>
                      <Plus size={16} />
                      Nueva reserva
                    </Button>
                  }
                />
              }
              columns={[
                ...(scope === "all"
                  ? [
                      {
                        label: "Propietario",
                        render: (r: Booking) => (r as BookingDetail).usuario,
                      },
                    ]
                  : []),
                { label: "Reserva", render: (r) => <CopyId id={r.id} /> },
                {
                  label: "Espacio",
                  render: (r) => (
                    <span className="cell-title">{spaceName(r.espacioId)}</span>
                  ),
                },
                { label: "Inicio", render: (r) => dateTime(r.fechaInicio) },
                { label: "Fin", render: (r) => dateTime(r.fechaFin) },
                {
                  label: "Estado",
                  render: (r) => <StateBadge state={r.estado} />,
                },
                { label: "Acciones", render: controls },
              ]}
            />
          </Card>
        )}
      </QueryStatus>
      {admin && (
        <Card className="manual-reservation">
          <SectionTitle
            title="Gestionar una reserva por ID"
            description="Confirma o cancela otra reserva cuando su propietario te comunique el identificador."
          />
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setConfirm({
                id: Number(f.get("id")),
                op: f.get("operation") as "confirmar" | "cancelar",
              });
            }}
          >
            <Field
              label="ID de reserva"
              name="id"
              type="number"
              min={1}
              step={1}
              required
            />
            <Select label="Operación" name="operation">
              <option value="confirmar">Confirmar</option>
              <option value="cancelar">Cancelar</option>
            </Select>
            <Button type="submit" disabled={action.busy}>
              Continuar
            </Button>
          </form>
          {manual && (
            <div className="manual-result">
              <span className="cell-title">Reserva #{manual.id}</span>
              <StateBadge state={manual.estado} />
              <span>{dateTime(manual.fechaInicio)}</span>
            </div>
          )}
        </Card>
      )}
      <Dialog
        open={open}
        onClose={close}
        title="Un nuevo plan"
        description="Elige un espacio y un horario de Santo Domingo. La disponibilidad se comprobará al guardar."
      >
        <form onSubmit={create}>
          {action.feedback}
          {!admin && (
            <Alert tone="info">
              Necesitas el permiso Reservar espacios aprobado para crear una
              reserva.
            </Alert>
          )}
          <Select
            label="Espacio"
            value={space}
            onChange={(e) => setSpace(e.target.value)}
            required
          >
            <option value="" disabled>
              Seleccionar un espacio
            </option>
            {spaces.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </Select>
          <div className="form-grid">
            <Field
              label="Inicio"
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              required
            />
            <Field
              label="Fin"
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              required
            />
          </div>
          <div className="dialog-actions">
            <Button
              type="button"
              variant="secondary"
              disabled={action.busy}
              onClick={close}
            >
              Volver
            </Button>
            <Button type="submit" loading={action.busy}>
              Crear reserva
            </Button>
          </div>
        </form>
      </Dialog>
      <Confirm
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={
          confirm?.op === "confirmar" ? "Confirmar reserva" : "Cancelar reserva"
        }
        description={`Se ${confirm?.op === "confirmar" ? "confirmará" : "cancelará"} la reserva #${confirm?.id}. ${confirm?.op === "cancelar" ? "Una reserva cancelada no puede reactivarse." : ""}`}
        onConfirm={() => void transition()}
        error={action.feedback}
        loading={action.busy}
        label={
          confirm?.op === "confirmar" ? "Confirmar reserva" : "Cancelar reserva"
        }
        danger={confirm?.op === "cancelar"}
      />
      <Dialog
        open={!!detail}
        onClose={() => setDetail(null)}
        title="Detalle de reserva"
      >
        {detail && (
          <dl className="details">
            <dt>Reserva</dt>
            <dd>#{detail.id}</dd>
            <dt>Propietario</dt>
            <dd>{detail.usuario}</dd>
            <dt>Espacio</dt>
            <dd>{detail.espacio}</dd>
            <dt>Inicio</dt>
            <dd>{dateTime(detail.fechaInicio)}</dd>
            <dt>Fin</dt>
            <dd>{dateTime(detail.fechaFin)}</dd>
            <dt>Estado</dt>
            <dd>
              <StateBadge state={detail.estado} />
            </dd>
          </dl>
        )}
      </Dialog>{" "}
    </>
  );
}
