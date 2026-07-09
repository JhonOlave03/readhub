// Utilidad local mínima, deliberadamente NO movida a packages/shared: es
// formateo genérico de errores para los handlers de Tools de esta app, no
// lógica de negocio de ReadHub. apps/web tiene su propio lib/utils.ts con
// la misma idea — mantener esta app sin importar nada de apps/web (ni
// viceversa) es justamente el objetivo de arquitectura desacoplada de esta
// fase.
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Ha ocurrido un error inesperado.";
}

export { getErrorMessage };
