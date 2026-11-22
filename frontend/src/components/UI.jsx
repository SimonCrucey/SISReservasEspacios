import { cloneElement, useId, useState } from "react";

export function Mensaje({ children, error = false }) {
  return children ? (
    <div
      role={error ? "alert" : "status"}
      className={`message ${error ? "error" : "success"}`}
    >
      {children}
    </div>
  ) : null;
}
export function Campo({ label, children, ...props }) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span id={`${id}-label`}>{label}</span>
      {children ? (
        cloneElement(children, { id, "aria-labelledby": `${id}-label` })
      ) : (
        <input id={id} {...props} />
      )}
    </label>
  );
}
export function Estado({ children }) {
  return <span className="badge">{children}</span>;
}
export function Tabla({ columns, rows, empty = "Todavía no hay registros." }) {
  return rows.length ? (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id ?? i}>
              {columns.map((c) => (
                <td key={c.label}>{c.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="empty">
      <span>○</span>
      <p>{empty}</p>
    </div>
  );
}
export function useAccion() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function run(action, success = "") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    error,
    message,
    feedback: (
      <>
        <Mensaje error>{error}</Mensaje>
        <Mensaje>{message}</Mensaje>
      </>
    ),
  };
}
