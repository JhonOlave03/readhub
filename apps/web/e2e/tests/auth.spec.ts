// Flujo principal de autenticación de ReadHub: login -> dashboard -> logout.
//
// Prerrequisito de entorno (no se puede evitar sin falsear el resultado):
// `readerUser()` usa uno de los usuarios sembrados por supabase/seed.sql
// ("Password: ReadHub123!" para todos), pre-confirmados vía SQL directo
// sobre auth.users. Ese seed solo existe en el stack LOCAL de Supabase
// (`supabase start` + `supabase db reset`) — contra el proyecto remoto este
// usuario no existe y el login fallará con un error real de credenciales
// inválidas, exactamente como le pasaría a cualquier usuario real. Para
// correr esta prueba en verde: apuntar apps/web/.env.local a un proyecto
// Supabase local con el seed aplicado (o sobrescribir E2E_READER_EMAIL /
// E2E_READER_PASSWORD hacia un usuario que sí exista en el entorno de
// destino).
import { expect, test } from "../fixtures/test"
import { readerUser } from "../data/users"

test.describe("Autenticación", () => {
  test("un usuario existente inicia sesión, ve su información y datos de la navegación, y cierra sesión", async ({
    loginPage,
    dashboardPage,
  }) => {
    const user = readerUser()

    // 1. Abrir la aplicación y acceder a Login.
    await loginPage.goto()

    // 2-3. Ingresar credenciales válidas y autenticarse contra el backend real.
    await loginPage.login(user)

    // 4. Validar la redirección al Dashboard tras una autenticación exitosa.
    await dashboardPage.expectLoaded()

    // 5. Comprobar que la información del usuario fue cargada correctamente
    // (nombre visible en el disparador del menú, email dentro del menú).
    await expect(dashboardPage.userMenuTrigger(user.displayName)).toBeVisible()
    await dashboardPage.openUserMenu(user.displayName)
    await dashboardPage.expectUserIdentityInMenu(user)
    await dashboardPage.closeUserMenu()

    // 6. Verificar que la navegación principal esté disponible.
    await dashboardPage.expectMainNavigationVisible()

    // 7. Cerrar sesión.
    await dashboardPage.logout(user.displayName)

    // 8. Comprobar el regreso a Login.
    await loginPage.expectLoaded()
  })
})
