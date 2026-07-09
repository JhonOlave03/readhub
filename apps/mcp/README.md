# @readhub/mcp

Servidor MCP (Model Context Protocol) de ReadHub, construido sobre el SDK
oficial [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk).

En esta fase el servidor solo se inicializa y expone el transporte STDIO —
**sin Tools, Resources ni Prompts implementadas todavía**, y sin ningún
acceso a Supabase ni lógica de negocio.

## Estructura

```
src/
  index.ts        # punto de entrada: crea el servidor, conecta el transporte
                   # stdio y arranca. Solo usa stderr para logs (stdout es el
                   # canal del protocolo JSON-RPC).
  server.ts        # createServer(): instancia McpServer y llama a los tres
                   # registradores de abajo.
  tools/index.ts     # registerTools(server) — no-op reservado
  resources/index.ts  # registerResources(server) — no-op reservado
  prompts/index.ts    # registerPrompts(server) — no-op reservado
```

Cuando se implementen Tools/Resources/Prompts reales, cada uno de los tres
registradores pasa a llamar a `server.registerTool(...)` /
`server.registerResource(...)` / `server.registerPrompt(...)`, reutilizando
`@readhub/services`, `@readhub/ai`, `@readhub/database` y `@readhub/types`
del monorepo — sin duplicar lógica.

## Comandos

```bash
npm run dev          # tsx watch src/index.ts — recarga en caliente
npm run build        # tsc — emite a dist/
npm run start        # node dist/index.js — requiere haber corrido build antes
npm run type-check   # tsc --noEmit
```

Todos también se pueden invocar desde la raíz del monorepo vía Turborepo
(`npm run dev`, `npm run build`, etc. — turbo filtra automáticamente por
workspace).

Al ser un proceso Node.js plano (no una app Next.js), este paquete **no**
usa `transpilePackages` para consumir `packages/*` — corre con `tsx` en
desarrollo y se compila con `tsc` (salida ESM real) para producción. Cuando
una fase futura conecte este servidor a `@readhub/services`/`@readhub/database`,
ambos mecanismos ya son capaces de resolver esos paquetes (fuente TypeScript
sin build propio) de la misma forma que `apps/web`.
