import { WEATHER_UNAVAILABLE, isWeatherUnavailable } from "../lib/weather";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock3,
  CloudSun,
  Monitor,
  Search,
  Volleyball,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../app/auth";
import SpaceManagement from "../components/space-management";
import { useApiQuery } from "../app/queries";
import { api, queryString } from "../lib/api";
import { localInput, validInterval } from "../lib/dates";
import type {
  Space,
  SpaceDetail,
  PageResult,
  WeatherRecommendation,
} from "../lib/types";
import { spaceTypes } from "../lib/types";
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  Field,
  PageHeader,
  QueryStatus,
  SearchField,
  Select,
  SectionTitle,
  useAction,
  cx,
  Pagination,
} from "../components/ui";
export default function Spaces() {
  const { user } = useAuth();
  const admin = user?.rol === "Administrador";
  const [status, setStatus] = useState("true");
  const [page, setPage] = useState(1);
  const [manage, setManage] = useState<SpaceDetail | null | undefined>(
    undefined,
  );
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const query = useApiQuery<PageResult<SpaceDetail>>(
    ["space-catalog", search, type, status, page],
    `/espacios?${queryString({ busqueda: search, tipo: type, activo: status, pagina: page, tamanoPagina: 24 })}`,
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [start, setStart] = useState(
    localInput(new Date(Date.now() + 86400000)),
  );
  const [end, setEnd] = useState(localInput(new Date(Date.now() + 90000000)));
  const [result, setResult] = useState<{
    disponible: boolean;
    motivo?: string;
    recomendado?: boolean;
  } | null>(null);
  const action = useAction();
  const [weatherUnavailable, setWeatherUnavailable] = useState(false);
  const chosen = query.data?.registros.find((x) => x.id === selected);
  const rows = (query.data?.registros || []).filter(
    (s) =>
      (!type || String(s.tipo) === type) &&
      s.nombre.toLocaleLowerCase("es").includes(search.toLocaleLowerCase("es")),
  );
  async function check(e: FormEvent, weather = false) {
    e.preventDefault();
    if (!chosen) return;
    setResult(null);
    setWeatherUnavailable(false);
    await action.run(async () => {
      const interval = validInterval(start, end);
      try {
        setResult(
          await api<WeatherRecommendation>(
            `/reservas/espacios/${chosen.id}/${weather ? "planificacion-exterior" : "disponibilidad"}?${queryString({ inicio: interval.fechaInicio, fin: interval.fechaFin })}`,
          ),
        );
      } catch (error) {
        if (weather && isWeatherUnavailable(error)) setWeatherUnavailable(true);
        else throw error;
      }
    });
  }
  return (
    <>
      <PageHeader
        eyebrow="ENCUENTRA TU LUGAR"
        title="Espacios para lo que viene."
        actions={
          admin && (
            <Button onClick={() => setManage(null)}>Nuevo espacio</Button>
          )
        }
        description="Explora salones, canchas y equipos. Consulta un horario antes de planificar."
      />
      <div className="toolbar">
        <SearchField
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          label="Buscar espacios"
          placeholder="Buscar un espacio…"
        />
        <div
          className="filter-tabs"
          role="group"
          aria-label="Filtrar espacios por tipo"
        >
          {[
            ["", "Todos"],
            ["1", "Salones"],
            ["2", "Canchas"],
            ["3", "Equipos"],
          ].map(([v, label]) => (
            <button
              key={v}
              className={cx(type === v && "selected")}
              aria-pressed={type === v}
              onClick={() => {
                setType(v);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {admin && (
        <Select
          label="Estado del catálogo"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
            setSelected(null);
          }}
        >
          <option value="true">Activos</option>
          <option value="false">Inactivos</option>
          <option value="">Todos los estados</option>
        </Select>
      )}
      <QueryStatus
        pending={query.isPending}
        error={query.error}
        retry={() => query.refetch()}
      >
        {!rows.length ? (
          <Card>
            <Empty
              icon={<Building2 size={26} />}
              title={
                search || type
                  ? "No encontramos coincidencias"
                  : "Todavía no hay espacios activos"
              }
              description={
                search || type
                  ? "Prueba otro nombre o cambia el filtro."
                  : "Cuando se habiliten espacios, podrás consultarlos aquí."
              }
            />
          </Card>
        ) : (
          <div className="spaces-grid">
            {rows.map((s) => {
              const Icon =
                s.tipo === 1 ? Building2 : s.tipo === 2 ? Volleyball : Monitor;
              return (
                <button
                  className={cx(
                    "space-card",
                    selected === s.id && "space-selected",
                  )}
                  key={s.id}
                  onClick={() => {
                    setSelected(s.id);
                    setResult(null);
                    action.clear();
                    document
                      .getElementById("horario")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  aria-pressed={selected === s.id}
                >
                  <div className={`space-art art-${s.tipo}`} aria-hidden="true">
                    <div className="court-outline">
                      <i />
                      <i />
                      <i />
                    </div>
                    <Icon size={45} strokeWidth={1.2} />
                    <span>0{String(s.id).slice(-2)}</span>
                  </div>
                  <div className="space-card-content">
                    <div className="space-meta">
                      <Badge tone={s.activo ? "green" : "neutral"}>
                        {s.activo ? "Activo" : "Inactivo"}
                      </Badge>
                      <span>{spaceTypes[s.tipo]}</span>
                    </div>
                    <h2>{s.nombre}</h2>
                    <div className="space-card-bottom">
                      <span>Espacio #{s.id}</span>
                      <span>
                        Consultar horario <ArrowUpRight size={16} />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </QueryStatus>
      <Pagination
        page={page}
        size={24}
        total={query.data?.total || 0}
        onChange={setPage}
      />
      {chosen && (
        <Card>
          <SectionTitle
            title={chosen.nombre}
            description={chosen.descripcion || "Sin descripción adicional"}
          />
          <p>
            {chosen.ubicacion || "Ubicación no especificada"} ·{" "}
            {chosen.capacidad
              ? `Capacidad: ${chosen.capacidad}`
              : "Capacidad no especificada"}
          </p>
          <div className="inline-actions">
            <Button variant="secondary" onClick={() => setManage(chosen)}>
              Ver detalles{admin ? " y administrar" : ""}
            </Button>
          </div>
        </Card>
      )}
      <SpaceManagement
        value={manage}
        onClose={() => setManage(undefined)}
        admin={admin}
      />
      <Card className="availability-card" id="horario">
        <SectionTitle
          title={
            chosen
              ? `Planifica en ${chosen.nombre}`
              : "Encuentra tu próximo horario"
          }
          description="Selecciona un espacio y el intervalo que necesitas. Hora de Santo Domingo."
          action={
            <span className="section-icon">
              <Clock3 size={21} />
            </span>
          }
        />
        {action.feedback}
        {weatherUnavailable && (
          <div className="availability-result" role="status">
            <CloudSun size={24} />
            <div>
              <h3>{WEATHER_UNAVAILABLE.title}</h3>
              <p>{WEATHER_UNAVAILABLE.message}</p>
            </div>
          </div>
        )}
        <form onSubmit={(e) => void check(e)} className="availability-form">
          <Select
            label="Espacio"
            required
            value={selected ?? ""}
            onChange={(e) => {
              setSelected(Number(e.target.value));
              setResult(null);
            }}
          >
            <option value="" disabled>
              Seleccionar espacio
            </option>
            {query.data?.registros
              .filter((s) => s.activo)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
          </Select>
          <Field
            label="Inicio"
            type="datetime-local"
            required
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              setResult(null);
            }}
          />
          <Field
            label="Fin"
            type="datetime-local"
            required
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setResult(null);
            }}
          />
          <div className="form-actions">
            <Button
              type="submit"
              loading={action.busy}
              disabled={!chosen || !chosen.activo}
            >
              <Search size={16} />
              Consultar disponibilidad
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={
                !chosen || !chosen.activo || chosen.tipo !== 2 || action.busy
              }
              title="La planificación exterior está disponible para canchas"
              onClick={(e) => {
                const form = e.currentTarget.form;
                if (form?.reportValidity()) void check(e, true);
              }}
            >
              <CloudSun size={17} />
              Planificación exterior
            </Button>
          </div>
        </form>
        {result && (
          <div
            className={cx(
              "availability-result",
              result.disponible && "available",
            )}
          >
            <span>
              {result.disponible ? (
                <CheckCircle2 size={25} />
              ) : (
                <Clock3 size={25} />
              )}
            </span>
            <div>
              <h3>
                {result.disponible
                  ? "Este horario está disponible"
                  : "Este horario ya está ocupado"}
              </h3>
              {result.motivo ? (
                <p>{result.motivo}</p>
              ) : (
                <p>
                  {result.disponible
                    ? "Puedes continuar y crear tu reserva."
                    : "Prueba otro intervalo para encontrar un espacio para tu plan."}
                </p>
              )}
              {result.recomendado !== undefined && (
                <Badge tone={result.recomendado ? "green" : "amber"}>
                  {result.recomendado
                    ? "Condiciones favorables"
                    : "Considera otro horario"}
                </Badge>
              )}
            </div>
            {result.disponible && (
              <Link
                className="button button-primary"
                to={`/reservas?${queryString({ nueva: 1, espacio: chosen?.id, inicio: start, fin: end })}`}
              >
                Reservar <ArrowUpRight size={15} />
              </Link>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
