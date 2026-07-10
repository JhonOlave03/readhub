import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // e2e/**: specs y Page Objects de Playwright, no código de la app
    // Next.js — las reglas de react-hooks no aplican (y de hecho producen
    // falsos positivos con el parámetro `use` de las fixtures de
    // Playwright, que no tiene relación con el hook `use` de React).
    // playwright-report/**, test-results/** y coverage/** son artefactos
    // generados (por Playwright y por `vitest run --coverage`
    // respectivamente) — nunca código fuente.
    ignores: [
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "e2e/**",
      "playwright-report/**",
      "test-results/**",
      "coverage/**",
    ],
  },
];

export default eslintConfig;
