import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// caminhos relativos: o mesmo build serve em localhost e em usuario.github.io/repositorio/
export default defineConfig({ base: "./", plugins: [react(), tailwindcss()] });
