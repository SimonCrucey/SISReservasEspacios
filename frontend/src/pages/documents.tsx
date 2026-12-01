import { useRef, useState } from "react";
import { UploadCloud, Download, Trash2, FileText } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useApiQuery } from "../app/queries";
import { api, downloadDocument } from "../lib/api";
import { bytes, dateTime } from "../lib/dates";
import type { DocumentItem } from "../lib/types";
import {
  Alert,
  Button,
  Card,
  Confirm,
  PageHeader,
  QueryStatus,
  SearchField,
  Table,
  useAction,
} from "../components/ui";
export default function Documents() {
  const q = useApiQuery<DocumentItem[]>(["documents"], "/documentos");
  const cache = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [search, setSearch] = useState("");
  const [remove, setRemove] = useState<DocumentItem | null>(null);
  const action = useAction();
  const [validation, setValidation] = useState("");
  function select(f?: File) {
    setValidation("");
    setFile(null);
    if (!f) return;
    if (!f.size) {
      setValidation("El archivo está vacío.");
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setValidation("El tamaño máximo es 10 MB.");
      return;
    }
    setFile(f);
  }
  return (
    <>
      <PageHeader
        eyebrow="ARCHIVOS PERSISTENTES"
        title="Documentos"
        actions={
          <Button
            variant="secondary"
            loading={q.isFetching}
            onClick={() => void q.refetch()}
          >
            Actualizar
          </Button>
        }
        description="Tus archivos, disponibles cuando los necesites. Los administradores pueden consultar todos los documentos visibles."
      />
      <Card
        className={`upload-zone ${drag ? "dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          select(e.dataTransfer.files[0]);
        }}
      >
        <UploadCloud size={32} />
        <h2>Arrastra un archivo hasta aquí</h2>
        <p>Hasta 10 MB. La API no restringe extensiones.</p>
        <input
          ref={input}
          type="file"
          aria-label="Seleccionar documento"
          onChange={(e) => select(e.target.files?.[0])}
        />
        <div className="inline-actions">
          <Button variant="secondary" onClick={() => input.current?.click()}>
            Elegir archivo
          </Button>
          {file && (
            <Button
              loading={action.busy}
              onClick={() =>
                void action.run(async () => {
                  const data = new FormData();
                  data.append("archivo", file);
                  await api("/documentos", { method: "POST", body: data });
                  setFile(null);
                  if (input.current) input.current.value = "";
                  await cache.invalidateQueries();
                }, "Documento subido. HTTP 201")
              }
            >
              Subir documento
            </Button>
          )}
        </div>
        {file && (
          <p>
            <strong>{file.name}</strong> · {bytes(file.size)}
          </p>
        )}
        {validation && <Alert>{validation}</Alert>}
        {!remove && action.feedback}
      </Card>
      <Card>
        <div className="toolbar">
          <h2>Biblioteca</h2>
          <SearchField value={search} onChange={setSearch} />
        </div>
        <QueryStatus pending={q.isPending} error={q.error} retry={q.refetch}>
          <Table
            rows={(q.data || []).filter((d) =>
              d.nombreOriginal.toLowerCase().includes(search.toLowerCase()),
            )}
            rowKey={(d) => d.id}
            label="Documentos visibles"
            columns={[
              {
                label: "Documento",
                render: (d) => (
                  <span className="file-name">
                    <FileText size={19} />
                    <strong>{d.nombreOriginal}</strong>
                  </span>
                ),
              },
              { label: "Tamaño", render: (d) => bytes(d.tamano) },
              { label: "Subido", render: (d) => dateTime(d.subidoEn) },
              {
                label: "Acciones",
                render: (d) => (
                  <div className="inline-actions">
                    <Button
                      variant="ghost"
                      disabled={action.busy}
                      onClick={() =>
                        void action.run(() =>
                          downloadDocument(d.id, d.nombreOriginal),
                        )
                      }
                    >
                      <Download size={16} />
                      Descargar
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        action.clear();
                        setRemove(d);
                      }}
                    >
                      <Trash2 size={16} />
                      Eliminar
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </QueryStatus>
      </Card>
      <Confirm
        open={!!remove}
        onClose={() => setRemove(null)}
        title="Eliminar documento"
        description={`«${remove?.nombreOriginal}» dejará de aparecer y no podrá descargarse. El servidor conserva su registro y archivo físico.`}
        loading={action.busy}
        danger
        label="Eliminar"
        error={action.feedback}
        onConfirm={() =>
          void action.run(async () => {
            await api(`/documentos/${remove?.id}`, { method: "DELETE" });
            setRemove(null);
            await cache.invalidateQueries();
          }, "Documento eliminado. HTTP 204")
        }
      />
    </>
  );
}
