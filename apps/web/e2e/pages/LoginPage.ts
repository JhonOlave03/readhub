import { expect, type Locator, type Page } from "@playwright/test"

import type { TestUser } from "../data/users"

// Selectores y acciones de /login (apps/web/app/(auth)/login/page.tsx ->
// AuthScreen -> LoginForm). Todos los locators se basan en roles/labels
// accesibles reales del formulario, no en atributos agregados solo para
// testing.
class LoginPage {
  readonly page: Page
  readonly heading: Locator
  readonly emailInput: Locator
  readonly passwordInput: Locator
  readonly submitButton: Locator
  readonly errorAlert: Locator

  constructor(page: Page) {
    this.page = page
    this.heading = page.getByRole("heading", { name: "Inicia sesión", exact: true })
    this.emailInput = page.getByLabel("Correo electrónico")
    this.passwordInput = page.getByLabel("Contraseña")
    // exact:true evita ambigüedad con el texto de estado "Iniciando sesión..."
    // que el mismo botón muestra mientras la petición está en curso.
    this.submitButton = page.getByRole("button", { name: "Iniciar sesión", exact: true })
    this.errorAlert = page.getByRole("alert")
  }

  async goto() {
    await this.page.goto("/login")
    await this.expectLoaded()
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL("/login")
    await expect(this.heading).toBeVisible()
  }

  async login(user: TestUser) {
    await this.emailInput.fill(user.email)
    await this.passwordInput.fill(user.password)
    await this.submitButton.click()
  }
}

export { LoginPage }
