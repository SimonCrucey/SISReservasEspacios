import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// El navegador solo llama a Vite. El proxy reenvía /api al ASP.NET Core local.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: process.env.API_TARGET || "http://127.0.0.1:5054",
        changeOrigin: true,
      },
    },
  },
  preview: {
    proxy: {
      "/api": {
        target: process.env.API_TARGET || "http://127.0.0.1:5054",
        changeOrigin: true,
      },
    },
  },
});
