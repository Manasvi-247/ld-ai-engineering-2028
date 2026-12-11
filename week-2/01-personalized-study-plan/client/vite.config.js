import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": "http://localhost:8001" },
  },
  // antd accounts for most of the ~1.3 MB bundle (~410 kB gzipped). This app runs locally,
  // so a single chunk is fine and the default 500 kB warning is raised accordingly.
  build: { chunkSizeWarningLimit: 1500 },
});
