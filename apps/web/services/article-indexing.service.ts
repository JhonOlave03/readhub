// Dispara la (re)generación del embedding de un artículo después de un
// cambio exitoso en `articles`. Deliberadamente separado de
// embedding.service.ts: este archivo debe poder importarse desde código
// que corre en el navegador (hooks/useUpload.ts es "use client"), así que
// no puede depender de paquetes exclusivos de Node (mammoth, unpdf) ni de
// la service role key. En vez de generar el embedding, solo notifica al
// Route Handler que sí corre en el servidor
// (app/api/v1/articles/[id]/reindex), que reutiliza embedding.service.ts
// sin duplicar su lógica.
//
// Deliberadamente "best-effort" (fire-and-forget, sin awaitar el
// resultado): la indexación es un proceso derivado de la publicación, no
// la operación principal. El artículo ya quedó guardado correctamente
// antes de llamar a esta función; un fallo de indexación no debe
// bloquear ni revertir la acción del usuario. El propio Route Handler
// registra el error en el servidor si la generación falla.
function triggerReindex(articleId: string): void {
  fetch(`/api/v1/articles/${articleId}/reindex`, { method: "POST" }).catch((err) => {
    console.error(`No se pudo disparar la indexación del artículo ${articleId}:`, err)
  })
}

export const articleIndexingService = {
  triggerReindex,
}
