import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // Las librerías (que casi no cambian) van en archivos aparte del código de la app: React y el router por un
        // lado, el resto por otro. Así ningún archivo pasa los 500 kB y el navegador los guarda en caché por separado.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[/](react|react-dom|react-router|scheduler)[/]/, priority: 2 },
            { name: "vendor", test: /node_modules/, priority: 1 },
          ],
        },
      },
    },
  },
  // /api va al backend como si fuera el mismo origen: es el mismo truco que el rewrite de Render.
  // Así la cookie de sesión es first-party y no hace falta CORS.
  server: {
    proxy: { "/api": "http://localhost:3000" },
  },
});
