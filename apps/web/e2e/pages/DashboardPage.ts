import { expect, type Locator, type Page } from "@playwright/test"

import type { TestUser } from "../data/users"

// Selectores y acciones del dashboard autenticado (apps/web/app/(dashboard)):
// el layout (Navbar + UserMenu) y la página de artículos. Los links de
// navegación y el disparador del menú de usuario se acotan al landmark
// <header> (role "banner") para no depender de que sean los únicos de la
// página con ese texto/rol.
class DashboardPage {
  readonly page: Page
  readonly heading: Locator
  readonly navbar: Locator
  readonly homeNavLink: Locator
  readonly chatNavLink: Locator
  readonly uploadNavLink: Locator
  readonly logoutMenuItem: Locator

  constructor(page: Page) {
    this.page = page
    this.heading = page.getByRole("heading", { name: "Artículos", exact: true })
    this.navbar = page.getByRole("banner")
    this.homeNavLink = this.navbar.getByRole("link", { name: "Inicio", exact: true })
    this.chatNavLink = this.navbar.getByRole("link", { name: "Asistente", exact: true })
    this.uploadNavLink = this.navbar.getByRole("link", { name: "Cargar artículo" })
    // Renderizado en un Portal por Radix al abrir el DropdownMenu, por eso
    // no se acota a `navbar` (ya no vive ahí en el DOM una vez abierto).
    this.logoutMenuItem = page.getByRole("menuitem", { name: "Cerrar sesión", exact: true })
  }

  /**
   * El disparador del UserMenu (Avatar + nombre) solo existe una vez que
   * useAuth() terminó de resolver la sesión (DashboardLayout deja de
   * mostrar el spinner de "initializing"); su nombre accesible depende del
   * usuario autenticado, por eso es un método y no un Locator fijo.
   */
  userMenuTrigger(displayName: string): Locator {
    return this.navbar.getByRole("button", { name: displayName })
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL("/")
    await expect(this.heading).toBeVisible()
  }

  async expectMainNavigationVisible() {
    await expect(this.homeNavLink).toBeVisible()
    await expect(this.chatNavLink).toBeVisible()
    await expect(this.uploadNavLink).toBeVisible()
  }

  async openUserMenu(displayName: string) {
    await this.userMenuTrigger(displayName).click()
    await expect(this.logoutMenuItem).toBeVisible()
  }

  async closeUserMenu() {
    await this.page.keyboard.press("Escape")
    await expect(this.logoutMenuItem).toBeHidden()
  }

  /** Requiere que el menú de usuario ya esté abierto (ver openUserMenu). */
  async expectUserIdentityInMenu(user: TestUser) {
    await expect(this.page.getByText(user.email, { exact: true })).toBeVisible()
  }

  async logout(displayName: string) {
    await this.openUserMenu(displayName)
    await this.logoutMenuItem.click()
  }
}

export { DashboardPage }
