// Usado por los callbacks `list` de los ResourceTemplate (readhub://
// articles/{id}, readhub://authors/{authorId}): resources/list los invoca
// para enumerar instancias concretas, y un fallo ahí (p. ej. sin
// credenciales de Supabase configuradas) no debe tumbar todo resources/list
// — los demás Resources deben seguir siendo listables. Ambos callbacks
// tenían exactamente este mismo try/catch-a-lista-vacía por separado; se
// centraliza aquí porque es lógica de manejo de fallos, no de dominio (no
// sabe nada de artículos ni autores).
async function safeOrEmpty<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load();
  } catch {
    return [];
  }
}

export { safeOrEmpty };
