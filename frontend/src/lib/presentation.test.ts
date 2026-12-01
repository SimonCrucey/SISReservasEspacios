import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { ApiError, errorText } from "./api";
import { BRAND } from "./brand";
import { isWeatherUnavailable, WEATHER_UNAVAILABLE } from "./weather";
describe("Mensajes de producto", () => {
  it.each([400, 401, 403, 404, 409, 429, 500, 503, 0])(
    "no expone detalles internos para %i",
    (status) => {
      const text = errorText(
        new ApiError(
          status,
          "HTTP 503 WEATHER_API_KEY SqlException /app/secret SELECT * FROM Usuarios",
        ),
      );
      expect(text).not.toMatch(
        /HTTP|503|WEATHER_API_KEY|SqlException|SELECT|secret/,
      );
      expect(text.length).toBeGreaterThan(15);
    },
  );
  it.each([
    "Este espacio ya está reservado durante el horario seleccionado.",
    "No puedes desactivar este espacio porque tiene reservas activas.",
    "El registro fue modificado por otro usuario.",
  ])("conserva un conflicto seguro: %s", (message) =>
    expect(errorText(new ApiError(409, message))).toBe(message),
  );
  it("conserva una validación de campo segura", () =>
    expect(
      errorText(new ApiError(400, "La capacidad debe ser mayor que cero.")),
    ).toContain("capacidad"));
  it("distingue credenciales y sesión", () => {
    expect(
      errorText(
        new ApiError(
          401,
          "El correo electrónico o la contraseña son incorrectos.",
        ),
      ),
    ).toContain("contraseña");
    expect(errorText(new ApiError(401, "Unauthorized"))).toContain("sesión");
  });
  it("oculta excepciones JS arbitrarias", () =>
    expect(errorText(new Error("TypeError secret /app"))).not.toContain(
      "TypeError",
    ));
  it.each([0, 500, 502, 503])(
    "presenta clima neutral ante fallo %i",
    (status) => {
      expect(
        isWeatherUnavailable(new ApiError(status, "SMTP WEATHER_API_KEY")),
      ).toBe(true);
      expect(WEATHER_UNAVAILABLE.title).toBe("Pronóstico no disponible");
      expect(WEATHER_UNAVAILABLE.message).not.toMatch(/HTTP|KEY/);
    },
  );
  it("no oculta errores de autorización o de intervalo como clima", () => {
    expect(isWeatherUnavailable(new ApiError(403, "No permitido"))).toBe(false);
    expect(isWeatherUnavailable(new ApiError(400, "Intervalo inválido"))).toBe(
      false,
    );
  });
  it("identidad comercial sin cambiar el nombre técnico", () => {
    expect(BRAND.name).toBe("NexSpace");
    expect(BRAND.subtitle).toBe("Gestión inteligente de espacios y recursos");
  });
});

it("decoración de autenticación usa la identidad nueva", () => {
  const css = readFileSync("src/styles.css", "utf8");
  expect(css).not.toContain('content: "S /"');
  expect(css).toContain('content: "N"');
});
