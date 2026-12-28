import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  root: "lifeops/ui",
  base: "/lifeops/",
  plugins: [tailwind()],
  build: { outDir: "../../portfolio-site/lifeops", emptyOutDir: true },
});
