import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// El .env vive en la raíz del monorepo (compartido con la API).
const ENV_DIR = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ENV_DIR, "");
  const apiPort = env.API_PORT ?? "3080";

  return {
    envDir: ENV_DIR,
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      // Puerto propio de ZYNEX para no chocar con otros proyectos locales (5173/5174).
      port: 5180,
      strictPort: true,
      // En desarrollo la web y la API comparten origen a través de este proxy (cookies de sesión sin CORS).
      // Codespaces y túneles: la web se abre desde otro dominio.
      allowedHosts: [".app.github.dev"],
      // En Codespaces la página llega por HTTPS en el puerto 443.
      hmr: process.env.CODESPACES ? { clientPort: 443 } : undefined,
      proxy: {
        "/api": { target: `http://localhost:${apiPort}`, changeOrigin: true },
        // Almacenamiento por el mismo origen (S3_PUBLIC_URL=/s3). changeOrigin conserva el host firmado de S3_ENDPOINT.
        "/s3": {
          target: env.S3_ENDPOINT ?? "http://127.0.0.1:8333",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/s3/, ""),
        },
      },
    },
    preview: { port: 5181, strictPort: true },
  };
});
