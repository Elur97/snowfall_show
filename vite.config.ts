import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// base: "./" にしておくと GitHub Pages のプロジェクトサイト
// (https://<user>.github.io/<repo>/) でも、任意のサブパス配信でも動く。
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  test: {
    include: ["src/**/*.test.ts"],
  },
});
