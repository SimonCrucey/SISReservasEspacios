// Los valores se presentan como texto React; nunca se interpreta HTML del servidor.
export function auditObject(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? v : { valor: v };
  } catch {
    return { valor: raw };
  }
}
export function safeAuditValue(key: string, value: unknown) {
  if (
    /password|contrase|token|secret|codigo|credential/i.test(key) &&
    !/^passwordActualizadaEn$/i.test(key)
  )
    return "[Protegido]";
  return value === undefined
    ? "No existía"
    : value === null
      ? "Sin valor"
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
}
export function auditDiff(before: string, after: string) {
  const a = auditObject(before),
    b = auditObject(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].map((key) => ({
    key,
    before: safeAuditValue(key, a[key]),
    after: safeAuditValue(key, b[key]),
    changed: JSON.stringify(a[key]) !== JSON.stringify(b[key]),
  }));
}
