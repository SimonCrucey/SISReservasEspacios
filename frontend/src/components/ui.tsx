import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Inbox,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { errorText } from "../lib/api";
export const cx = (...parts: (string | false | undefined | null)[]) =>
  parts.filter(Boolean).join(" ");
export function Button({
  variant = "primary",
  loading = false,
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
}) {
  return (
    <button
      className={cx("button", `button-${variant}`, className)}
      {...props}
      disabled={props.disabled || loading}
    >
      {loading && <Loader2 size={16} className="spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
export function IconButton({
  label,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      title={label}
      {...props}
    >
      {children}
    </button>
  );
}
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "blue" | "green" | "amber" | "red";
}) {
  return (
    <span className={`badge badge-${tone}`}>
      <span className="badge-dot" aria-hidden="true" />
      {children}
    </span>
  );
}
export function StateBadge({
  state,
  kind = "booking",
}: {
  state: number;
  kind?: "booking" | "request" | "mail";
}) {
  const names =
    kind === "booking"
      ? { 1: "Pendiente", 2: "Confirmada", 3: "Cancelada", 4: "Completada" }
      : kind === "request"
        ? { 1: "Pendiente", 2: "Aprobada", 3: "Rechazada", 4: "Aplicada" }
        : { 1: "Pendiente", 2: "Enviado", 3: "Fallido" };
  return (
    <Badge
      tone={
        state === 1
          ? "amber"
          : state === 3
            ? "red"
            : state === 4
              ? "green"
              : "blue"
      }
    >
      {names[state as keyof typeof names] || "Estado desconocido"}
    </Badge>
  );
}
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {actions && <div className="header-actions">{actions}</div>}
    </div>
  );
}
export function Card({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={cx("card", className)} {...props}>
      {children}
    </section>
  );
}
export function SectionTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function Field({
  label,
  hint,
  children,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={props.id || id}>{label}</label>
      {children ? <div>{children}</div> : <input id={id} {...props} />}{" "}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
export function Select({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={props.id || id}>{label}</label>
      <select id={id} {...props}>
        {children}
      </select>
    </div>
  );
}
export function Alert({
  children,
  tone = "error",
  action,
}: {
  children: ReactNode;
  tone?: "error" | "info" | "success";
  action?: ReactNode;
}) {
  return (
    <div
      className={`alert alert-${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <AlertCircle size={18} aria-hidden="true" />
      <div>{children}</div>
      {action}
    </div>
  );
}
export function Empty({
  title = "Todavía no hay datos",
  description = "Cuando tengas actividad, la verás aquí.",
  action,
  icon,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon || <Inbox size={25} />}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="skeletons" role="status" aria-label="Cargando datos">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}
export function QueryStatus({
  pending,
  error,
  retry,
  children,
}: {
  pending: boolean;
  error: unknown;
  retry?: () => unknown;
  children: ReactNode;
}) {
  if (pending) return <Skeleton />;
  if (error)
    return (
      <Alert
        action={
          retry && (
            <Button variant="ghost" onClick={() => retry()}>
              <RefreshCw size={15} />
              Reintentar
            </Button>
          )
        }
      >
        {errorText(error)}
      </Alert>
    );
  return <>{children}</>;
}
export interface Column<T> {
  label: string;
  render: (row: T) => ReactNode;
  className?: string;
}
export function Table<T>({
  rows,
  columns,
  rowKey,
  label,
  empty,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  label: string;
  empty?: ReactNode;
}) {
  if (!rows.length) return <>{empty || <Empty />}</>;
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
      <table>
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label} scope="col" className={c.className}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => (
                <td key={c.label} className={c.className}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function SearchField({
  value,
  onChange,
  placeholder = "Buscar…",
  label = "Buscar",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
}) {
  return (
    <div className="search-field">
      <Search size={17} aria-hidden="true" />
      <input
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <IconButton label="Limpiar búsqueda" onClick={() => onChange("")}>
          <X size={14} />
        </IconButton>
      )}
    </div>
  );
}
export function CopyId({ id }: { id: string | number }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) {
      const t = setTimeout(() => setDone(false), 1500);
      return () => clearTimeout(t);
    }
  }, [done]);
  return (
    <span className="copy-id">
      <code title={String(id)}>
        {typeof id === "number" ? `#${id}` : id.slice(0, 8)}
      </code>
      <IconButton
        label={`Copiar identificador ${id}`}
        onClick={() => {
          void navigator.clipboard
            ?.writeText(String(id))
            .then(() => setDone(true))
            .catch(() => setDone(false));
        }}
      >
        {done ? <Check size={13} /> : <Copy size={13} />}
      </IconButton>
    </span>
  );
}
export function Pagination({
  page,
  size,
  total,
  onChange,
}: {
  page: number;
  size: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const max = Math.max(1, Math.ceil(total / size));
  return (
    <div className="pagination">
      <span>
        {total
          ? `${(page - 1) * size + 1}–${Math.min(page * size, total)} de ${total}`
          : "Sin resultados"}
      </span>
      <div>
        <IconButton
          label="Página anterior"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft size={18} />
        </IconButton>
        <span>
          Página {page} de {max}
        </span>
        <IconButton
          label="Página siguiente"
          disabled={page >= max}
          onClick={() => onChange(page + 1)}
        >
          <ChevronRight size={18} />
        </IconButton>
      </div>
    </div>
  );
}
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      opener.current = document.activeElement as HTMLElement;
      el.showModal();
    } else if (!open && el.open) {
      el.close();
      queueMicrotask(() => {
        if (document.querySelector("dialog[open]")) return;
        const previous = opener.current;
        const target =
          previous?.isConnected &&
          previous !== document.body &&
          !previous.closest("dialog:not([open])") &&
          !previous.classList.contains("skip-link")
            ? previous
            : document.querySelector<HTMLElement>("main");
        target?.focus({ preventScroll: true });
      });
    }
    return () => {};
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={cx("dialog", className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <div className="dialog-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {description && <p id={descriptionId}>{description}</p>}
        </div>
        <IconButton label="Cerrar diálogo" onClick={onClose}>
          <X size={19} />
        </IconButton>
      </div>
      {children}
    </dialog>
  );
}
export function Confirm({
  open,
  onClose,
  onConfirm,
  title,
  description,
  loading = false,
  label = "Confirmar",
  danger = false,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  loading?: boolean;
  label?: string;
  danger?: boolean;
  error?: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!loading) onClose();
      }}
      title={title}
      description={description}
    >
      {error}
      <div className="dialog-actions">
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          Volver
        </Button>
        <Button
          variant={danger ? "danger" : "primary"}
          onClick={onConfirm}
          loading={loading}
        >
          {label}
        </Button>
      </div>
    </Dialog>
  );
}
const ToastContext = createContext<(message: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(""), 5000);
      return () => clearTimeout(t);
    }
  }, [message]);
  return (
    <ToastContext.Provider value={setMessage}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {message && (
          <div className="toast">
            <CheckCircle2 size={19} />
            <span>{message}</span>
            <IconButton label="Cerrar mensaje" onClick={() => setMessage("")}>
              <X size={16} />
            </IconButton>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const toast = useContext(ToastContext);
  const run = useCallback(
    async (fn: () => Promise<unknown>, success?: string) => {
      if (lock.current) return false;
      lock.current = true;
      setBusy(true);
      setError("");
      try {
        await fn();
        if (success) toast(success);
        return true;
      } catch (e) {
        setError(errorText(e));
        return false;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [toast],
  );
  return {
    busy,
    error,
    run,
    clear: () => setError(""),
    feedback: error ? <Alert>{error}</Alert> : null,
  };
}
