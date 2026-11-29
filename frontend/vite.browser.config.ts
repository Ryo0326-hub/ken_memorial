import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Browser baselines must never inherit the development backend proxy or .env.
export default defineConfig({
  plugins: [react()],
  envDir: false,
  define: { "import.meta.env.VITE_API_BASE_URL": JSON.stringify("") },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { outDir: "dist-baseline" },
  server: { proxy: {} },
  preview: { proxy: {} },
});
