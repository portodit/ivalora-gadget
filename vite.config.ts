import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

// Target proxy saat dev. Domain produksi masih mengarah ke VPS lama, jadi
// default memakai IP VPS aktif. Bisa dioverride lewat VITE_UPLOAD_PROXY_TARGET.
const uploadProxyTarget = process.env.VITE_UPLOAD_PROXY_TARGET || "http://210.79.190.214";

export default defineConfig({
  server: {
    host: "::",
    port: 5173,
    allowedHosts: true,
    hmr: { overlay: false },
    proxy: {
      "/upload-api": {
        target: uploadProxyTarget,
        changeOrigin: true,
        secure: false,
      },
      "/uploads": {
        target: uploadProxyTarget,
        changeOrigin: true,
        secure: false,
      },
    },
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
