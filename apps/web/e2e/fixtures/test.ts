import { test as base } from "@playwright/test"

import { LoginPage } from "../pages/LoginPage"
import { DashboardPage } from "../pages/DashboardPage"

// Utilidad reutilizable entre specs: extiende el `test` de Playwright con
// los Page Objects ya instanciados sobre la `page` de cada prueba, para que
// ningún spec tenga que repetir `new LoginPage(page)` / `new
// DashboardPage(page)`. Cualquier spec futuro (registro, upload, chat,
// etc.) puede importar este mismo `test` en vez de reimplementar el
// cableado.
interface Fixtures {
  loginPage: LoginPage
  dashboardPage: DashboardPage
}

const test = base.extend<Fixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page))
  },
  dashboardPage: async ({ page }, use) => {
    await use(new DashboardPage(page))
  },
})

export { test }
export { expect } from "@playwright/test"
