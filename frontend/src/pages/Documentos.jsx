import { useEffect, useState } from "react";
import { api, fecha } from "../services/api.js";
import { Campo, Tabla, useAccion } from "../components/UI.jsx";
export default function Documentos() {
  const [items, setItems] = useState([]);
  const action = useAccion();
  async function load() {
    setItems(await api("/documentos"));
  }
  useEffect(() => {
    action.run(load);
  }, []);
  function upload(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = new FormData(form);
    action.run(async () => {
      await api("/documentos", { method: "POST", body });
      form.reset();
      await load();
    }, "HTTP 201: documento guardado.");
  }
  async function download(item) {
    const result = await api(`/documentos/${item.id}/descargar`, {
      blob: true,
    });
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = item.nombreOriginal;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <h1>Tus documentos, a mano</h1>
      <p className="muted">
        Estándar ve sus documentos; Administrador ve todos los visibles.
      </p>
      {action.feedback}
      <section className="card">
        <h2>Subir documento</h2>
        <form className="inline-form" onSubmit={upload}>
          <Campo
            label="Archivo (máximo 10 MiB)"
            name="archivo"
            type="file"
            required
          />
          <button disabled={action.busy}>Subir documento</button>
        </form>
      </section>
      <section className="card">
        <div className="section-title">
          <h2>Archivos disponibles</h2>
          <button
            className="ghost"
            disabled={action.busy}
            onClick={() => action.run(load)}
          >
            Actualizar
          </button>
        </div>
        <Tabla
          rows={items}
          columns={[
            { label: "Nombre", render: (r) => r.nombreOriginal },
            { label: "Tipo", render: (r) => r.mime },
            {
              label: "Tamaño",
              render: (r) => `${(r.tamano / 1024).toFixed(1)} KiB`,
            },
            { label: "Fecha", render: (r) => fecha(r.subidoEn) },
            {
              label: "Acciones",
              render: (r) => (
                <div className="actions">
                  <button
                    className="small"
                    disabled={action.busy}
                    onClick={() => action.run(() => download(r))}
                  >
                    Descargar
                  </button>
                  <button
                    className="small secondary"
                    disabled={action.busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "¿Eliminar lógicamente este documento? Se conserva el archivo físico.",
                        )
                      )
                        action.run(async () => {
                          await api(`/documentos/${r.id}`, {
                            method: "DELETE",
                          });
                          await load();
                        }, "HTTP 204: documento eliminado del listado.");
                    }}
                  >
                    Eliminar
                  </button>
                </div>
              ),
            },
          ]}
        />
      </section>
    </>
  );
}
