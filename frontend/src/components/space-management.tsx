import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { spaceTypes, type SpaceDetail } from "../lib/types";
import {
  Alert,
  Button,
  Confirm,
  CopyId,
  Dialog,
  Field,
  Select,
  useAction,
} from "./ui";
export default function SpaceManagement({
  value,
  onClose,
  admin,
}: {
  value: SpaceDetail | null | undefined;
  onClose: () => void;
  admin: boolean;
}) {
  const cache = useQueryClient();
  const action = useAction();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [draft, setDraft] = useState({
    nombre: "",
    tipo: "1",
    descripcion: "",
    ubicacion: "",
    capacidad: "",
  });
  useEffect(() => {
    setEdit(value === null);
    setConfirm(false);
    action.clear();
    setDraft({
      nombre: value?.nombre || "",
      tipo: String(value?.tipo || 1),
      descripcion: value?.descripcion || "",
      ubicacion: value?.ubicacion || "",
      capacidad: value?.capacidad ? String(value.capacidad) : "",
    });
  }, [value]);
  async function save() {
    await action.run(
      async () => {
        await api(`/espacios${value ? `/${value.id}` : ""}`, {
          method: value ? "PUT" : "POST",
          body: {
            ...draft,
            tipo: Number(draft.tipo),
            capacidad: draft.capacidad ? Number(draft.capacidad) : null,
            ...(value ? { version: value.version } : {}),
          },
        });
        await cache.invalidateQueries();
        onClose();
      },
      value ? "Espacio actualizado. HTTP 200" : "Espacio creado. HTTP 201",
    );
  }
  return (
    <>
      <Dialog
        open={value !== undefined}
        onClose={() => {
          if (!action.busy) onClose();
        }}
        title={
          value === null
            ? "Nuevo espacio"
            : edit
              ? "Editar espacio"
              : "Detalles del espacio"
        }
      >
        {edit ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Field
              label="Nombre del espacio"
              required
              maxLength={150}
              value={draft.nombre}
              onChange={(e) => setDraft({ ...draft, nombre: e.target.value })}
            />
            <Select
              label="Tipo de espacio"
              value={draft.tipo}
              onChange={(e) => setDraft({ ...draft, tipo: e.target.value })}
            >
              {Object.entries(spaceTypes).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Field
              label="Descripción"
              maxLength={1000}
              value={draft.descripcion}
              onChange={(e) =>
                setDraft({ ...draft, descripcion: e.target.value })
              }
            />
            <Field
              label="Ubicación"
              maxLength={200}
              value={draft.ubicacion}
              onChange={(e) =>
                setDraft({ ...draft, ubicacion: e.target.value })
              }
            />
            <Field
              label="Capacidad (opcional)"
              type="number"
              min={1}
              max={100000}
              step={1}
              value={draft.capacidad}
              onChange={(e) =>
                setDraft({ ...draft, capacidad: e.target.value })
              }
            />
            {action.feedback}
            <div className="dialog-actions">
              <Button type="submit" loading={action.busy}>
                {value ? "Guardar cambios" : "Crear espacio"}
              </Button>
            </div>
          </form>
        ) : (
          value && (
            <>
              <dl className="details">
                <dt>Nombre</dt>
                <dd>{value.nombre}</dd>
                <dt>Tipo</dt>
                <dd>{spaceTypes[value.tipo]}</dd>
                <dt>Descripción</dt>
                <dd>{value.descripcion || "Sin descripción"}</dd>
                <dt>Ubicación</dt>
                <dd>{value.ubicacion || "No especificada"}</dd>
                <dt>Capacidad</dt>
                <dd>{value.capacidad ?? "No especificada"}</dd>
                <dt>Estado</dt>
                <dd>{value.activo ? "Activo" : "Inactivo"}</dd>
                <dt>ID</dt>
                <dd>
                  <CopyId id={value.id} />
                </dd>
                {admin && (
                  <>
                    <dt>Referencia de auditoría</dt>
                    <dd>
                      <CopyId id={value.referenciaAuditoria} />
                    </dd>
                  </>
                )}
              </dl>
              {admin && (
                <div className="inline-actions">
                  <Button onClick={() => setEdit(true)}>Editar espacio</Button>
                  <Button variant="secondary" onClick={() => setConfirm(true)}>
                    {value.activo ? "Desactivar espacio" : "Reactivar espacio"}
                  </Button>
                </div>
              )}
              {action.feedback}
            </>
          )
        )}
      </Dialog>
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title={value?.activo ? "Desactivar espacio" : "Reactivar espacio"}
        description={
          value?.activo
            ? "No se permite desactivar si existen reservas pendientes o confirmadas cuyo intervalo aún no finaliza. No se cancelará ni eliminará ninguna reserva."
            : "El espacio volverá a estar disponible para nuevas reservas."
        }
        error={action.feedback}
        loading={action.busy}
        onConfirm={() =>
          void action.run(async () => {
            await api(
              `/espacios/${value?.id}/${value?.activo ? "desactivar" : "reactivar"}`,
              { method: "POST", body: { version: value?.version } },
            );
            setConfirm(false);
            onClose();
            await cache.invalidateQueries();
          }, "Estado del espacio actualizado.")
        }
      />
    </>
  );
}
