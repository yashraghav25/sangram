import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Pre-bundling MapLibre breaks the URL of its web worker in dev ("Worker failed to load").
  optimizeDeps: { exclude: ["maplibre-gl"] },
});
