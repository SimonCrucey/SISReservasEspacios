export type Role = "Administrador" | "Estandar";
export interface User {
  id: string;
  nombre: string;
  email: string;
  rol: Role;
}
export interface ManagedUser {
  id: string;
  nombre: string;
  email: string;
  rol: 1 | 2;
  activo: boolean;
}
export interface UserSummary {
  id: string;
  nombre: string;
}
export interface Space {
  id: number;
  nombre: string;
  tipo: 1 | 2 | 3;
}
export type BookingState = 1 | 2 | 3 | 4;
export interface Booking {
  id: number;
  espacioId: number;
  fechaInicio: string;
  fechaFin: string;
  estado: BookingState;
}
export interface PermissionRequest {
  id: string;
  solicitanteId: string;
  solicitanteNombre: string;
  permiso: 3 | 4;
  estado: 1 | 2 | 3 | 4;
  creadaEn: string;
  resueltaPorId: string | null;
  resueltaPorNombre: string | null;
  resueltaEn: string | null;
  aplicadaEn: string | null;
  motivoRechazo: string | null;
}
export interface DocumentItem {
  id: string;
  nombreOriginal: string;
  mime: string;
  tamano: number;
  subidoEn: string;
  usuarioId: string;
}
export interface Notification {
  id: string;
  asunto: string;
  mensaje: string;
  creadaEn: string;
  leidaEn: string | null;
}
export interface Inbox {
  noLeidas: number;
  notificaciones: Notification[];
}
export interface Preferences {
  correoHabilitado: boolean;
}
export interface RequestReport {
  inicio: string;
  fin: string;
  total: number;
  grupos: { estado: number; total: number }[];
}
export interface BookingReport {
  inicio: string;
  fin: string;
  totalReservas: number;
  totalHoras: number;
  grupos: {
    espacioId: number;
    espacio: string;
    estado: number;
    reservas: number;
    horas: number;
  }[];
}
export interface AuditRecord {
  id: string;
  actorId: string;
  accion: string;
  entidad: string;
  entidadId: string;
  fechaUtc: string;
  valorAnterior: string;
  valorNuevo: string;
}
export interface AuditPage {
  total: number;
  pagina: number;
  tamanoPagina: number;
  registros: AuditRecord[];
}
export interface Mail {
  id: string;
  destinatario: string;
  estado: 1 | 2 | 3;
  intentos: number;
  creadoEn: string;
  enviadoEn: string | null;
  ultimoIntentoEn: string | null;
  ultimoError: string | null;
}
export interface MailPage {
  total: number;
  pagina: number;
  correos: Mail[];
}
export interface WeatherRecommendation {
  espacioId: number;
  disponible: boolean;
  recomendado: boolean;
  motivo: string;
}
export const bookingStates: Record<number, string> = {
  1: "Pendiente",
  2: "Confirmada",
  3: "Cancelada",
  4: "Completada",
};
export const requestStates: Record<number, string> = {
  1: "Pendiente",
  2: "Aprobada",
  3: "Rechazada",
  4: "Aplicada",
};
export const spaceTypes: Record<number, string> = {
  1: "Salón",
  2: "Cancha",
  3: "Equipo",
};
export const permissions: Record<number, string> = {
  3: "Consultar usuarios",
  4: "Reservar espacios",
};
export const mailStates: Record<number, string> = {
  1: "Pendiente",
  2: "Enviado",
  3: "Fallido",
};
export interface SpaceDetail extends Space {
  activo: boolean;
  descripcion: string;
  ubicacion: string;
  capacidad: number | null;
  version: string;
  referenciaAuditoria: string;
}
export interface PageResult<T> {
  total: number;
  pagina: number;
  tamanoPagina: number;
  registros: T[];
}
export interface BookingDetail extends Booking {
  espacio: string;
  usuarioId: string;
  usuario: string;
}
