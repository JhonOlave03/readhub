// Datos de prueba del flujo de autenticación. `reader1@readhub.test` es uno
// de los 5 usuarios sembrados por supabase/seed.sql (mismo password para
// todos: "ReadHub123!"), pre-confirmados vía SQL directo sobre auth.users.
// Ese seed solo se aplica contra el stack LOCAL de Supabase
// (`supabase start` + `supabase db reset`), nunca contra el proyecto
// remoto — por eso el E2E de login solo puede correr en verde apuntando a
// Supabase local. Sobrescribible por variable de entorno para poder
// apuntar a otro proyecto/usuario sin tocar el código del test.
interface TestUser {
  email: string
  password: string
  /** DashboardLayout deriva el nombre mostrado como email.split("@")[0]. */
  displayName: string
}

function readerUser(): TestUser {
  const email = process.env.E2E_READER_EMAIL ?? "reader1@readhub.test"
  return {
    email,
    password: process.env.E2E_READER_PASSWORD ?? "ReadHub123!",
    displayName: email.split("@")[0],
  }
}

export { readerUser }
export type { TestUser }
