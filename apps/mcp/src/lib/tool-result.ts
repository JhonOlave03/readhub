import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

// Las 10 Tools seguían exactamente esta misma envoltura {content,
// structuredContent} / {content, isError} en cada retorno — solo variaba el
// texto/dato. Centralizarla aquí no cambia el comportamiento de ninguna
// Tool, solo evita repetir la forma del objeto en cada archivo.
function toolResult<T extends Record<string, unknown>>(
  text: string,
  structuredContent: T
): CallToolResult {
  return {
    content: [{ type: "text", text }],
    structuredContent,
  };
}

function toolError(text: string): CallToolResult {
  return {
    content: [{ type: "text", text }],
    isError: true,
  };
}

export { toolResult, toolError };
