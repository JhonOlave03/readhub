import { defineConfig, devices } from "@playwright/test"

const isCI = !!process.env.CI

// Permite apuntar a un despliegue ya existente (p. ej. un preview de
// Vercel) sin tocar esta configuración: PLAYWRIGHT_BASE_URL sobrescribe el
// servidor local levantado por `webServer` más abajo.
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000"

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./e2e/test-results",
  fullyParallel: true,
  // Evita que un `.only` olvidado en un commit silencie el resto de la
  // suite en CI sin que nadie lo note.
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI
    ? [
        ["github"],
        ["html", { outputFolder: "./e2e/playwright-report", open: "never" }],
        ["junit", { outputFile: "./e2e/playwright-report/junit.xml" }],
      ]
    : [["html", { outputFolder: "./e2e/playwright-report", open: "never" }], ["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  // No se usa si PLAYWRIGHT_BASE_URL apunta a un despliegue externo (el
  // proceso no se lanza porque nada intenta conectarse a localhost).
  webServer: {
    // En CI se sirve el build de producción (paridad real con lo que se
    // despliega, sin el overhead de HMR de `next dev`); en local se
    // reutiliza `next dev` si ya está corriendo, para no relanzar el
    // servidor en cada ejecución de la suite.
    command: isCI ? "npm run build && npm run start" : "npm run dev",
    url: baseURL,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
})
