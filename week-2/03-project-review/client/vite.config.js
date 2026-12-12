import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5175,
    strictPort: true,
    proxy: { "/api": "http://localhost:8003" },
  },
  // antd is most of the bundle. The app runs locally, so one chunk is fine.
  build: { chunkSizeWarningLimit: 1600 },
});
