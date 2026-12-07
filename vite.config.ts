import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@shared": path.resolve(__dirname, "shared"),
    },
  },
  // Vorab optimieren, damit der erste Upload im Dev-Server keinen Seiten-Reload auslöst.
  optimizeDeps: { include: ["pdfjs-dist", "jszip"] },
  // Seiten werden einzeln nachgeladen (src/pages/lazy.ts). Die größten Pakete – PDF-Leser und
  // Diagramme – laden nur bei Bedarf; der Grenzwert ist daher etwas höher als der Standard (500 kB).
  build: { chunkSizeWarningLimit: 520 },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: `http://localhost:${process.env.API_PORT ?? 8787}`,
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: "node",
  },
} as any);
