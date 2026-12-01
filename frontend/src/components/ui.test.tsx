import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { Button, Dialog, useAction } from "./ui";
import { ThemeProvider, useTheme } from "../app/theme";
it("bloquea botones durante una operación aunque disabled sea false", () => {
  render(
    <Button loading disabled={false}>
      Guardar
    </Button>,
  );
  expect(screen.getByRole("button")).toBeDisabled();
});
it("impide envíos duplicados incluso antes del siguiente render", async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  function Form() {
    const a = useAction();
    return (
      <Button
        onClick={() => {
          void a.run(save);
          void a.run(save);
        }}
      >
        Guardar
      </Button>
    );
  }
  render(<Form />);
  fireEvent.click(screen.getByText("Guardar"));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
});
it("expone el diálogo con nombre accesible", () => {
  render(
    <Dialog open onClose={() => {}} title="Confirmación">
      Contenido
    </Dialog>,
  );
  expect(screen.getByRole("dialog", { name: "Confirmación" })).toBeVisible();
});
function Themes() {
  const { theme, setTheme } = useTheme();
  return <button onClick={() => setTheme("light")}>{theme}</button>;
}
it("inicia oscuro y solo persiste la preferencia visual", async () => {
  render(
    <ThemeProvider>
      <Themes />
    </ThemeProvider>,
  );
  expect(screen.getByText("dark")).toBeVisible();
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() =>
    expect(document.documentElement.dataset.theme).toBe("light"),
  );
  expect(localStorage.length).toBe(1);
  expect(localStorage.getItem("sisreservas.theme")).toBe("light");
});
it("devuelve el foco al disparador al cerrar sin dejarlo en un control oculto", async () => {
  function Example() {
    const [open, setOpen] = React.useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Abrir prueba</button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Foco">
          <input aria-label="Dentro" />
          <button onClick={() => setOpen(false)}>Finalizar</button>
        </Dialog>
      </>
    );
  }
  render(<Example />);
  const trigger = screen.getByRole("button", { name: "Abrir prueba" });
  trigger.focus();
  fireEvent.click(trigger);
  screen.getByLabelText("Dentro").focus();
  fireEvent.click(screen.getByRole("button", { name: "Finalizar" }));
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});
