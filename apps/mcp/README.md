# @readhub/mcp

Servidor MCP (Model Context Protocol) de ReadHub, construido sobre el SDK
oficial [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk).

El servidor se inicializa, expone el transporte STDIO, y ya tiene acceso
cableado a toda la lógica de negocio compartida del monorepo
(`@readhub/services`, `@readhub/database`, `@readhub/shared`,
`@readhub/types`) — **sin Tools, Resources ni Prompts implementadas
todavía**, y sin realizar ninguna llamada real a Supabase en esta fase.

## Estructura

```
src/
  index.ts        # punto de entrada: crea el servidor, conecta el transporte
                   # stdio y arranca. Solo usa stderr para logs (stdout es el
                   # canal del protocolo JSON-RPC).
  server.ts        # createServer(): instancia McpServer y llama a los tres
                   # registradores de abajo.
  context.ts        # createMcpContext(): construye el cliente Supabase admin
                   # y expone los 7 servicios de @readhub/services + el
                   # validador de @readhub/shared, listos para que las
                   # futuras Tools los usen. Deliberadamente NO se invoca
                   # todavía (requiere NEXT_PUBLIC_SUPABASE_URL/
                   # SUPABASE_SERVICE_ROLE_KEY, sin configurar aquí aún).
  tools/index.ts     # registerTools(server) — no-op reservado
  resources/index.ts  # registerResources(server) — no-op reservado
  prompts/index.ts    # registerPrompts(server) — no-op reservado
```

Cuando se implementen Tools/Resources/Prompts reales, cada uno de los tres
registradores pasa a llamar a `server.registerTool(...)` /
`server.registerResource(...)` / `server.registerPrompt(...)`, usando
`createMcpContext()` (de `context.ts`) para acceder a
`context.services.article`, `context.services.chat`, etc. — sin duplicar
ninguna lógica ya escrita en `packages/services`.

## Integración con el monorepo

Este paquete depende de `@readhub/database`, `@readhub/services`,
`@readhub/shared` y `@readhub/types` (declarados en `package.json`, igual
que `apps/web`). No depende de `@readhub/config` ni `@readhub/ai`
directamente — los recibe transitivamente a través de `@readhub/services`,
que sí los usa.

No importa nada de `apps/web` (ni al revés): ambas apps son consumidoras
independientes de los mismos `packages/*`, nunca una de la otra —
arquitectura desacoplada.

## Comandos

```bash
npm run dev          # tsx watch src/index.ts — recarga en caliente
npm run build        # tsup — empaqueta a dist/index.js
npm run start        # node dist/index.js — requiere haber corrido build antes
npm run type-check   # tsc --noEmit
```

Todos también se pueden invocar desde la raíz del monorepo vía Turborepo.

### Por qué tsup y no `tsc` para el build

A diferencia de `apps/web` (donde Next.js compila `packages/*` sobre la
marcha vía `transpilePackages`, porque su propio bundler ya existe), este
paquete es un proceso Node.js plano — no hay ningún bundler de por medio a
menos que se agregue uno. `packages/*` se distribuyen como TypeScript
fuente sin build propio, así que un `node dist/index.js` no podría
ejecutar un `import` directo a esos `.ts`. `tsup` (esbuild) resuelve esto
empaquetando `@readhub/*` en un único `dist/index.js` (`noExternal` en
`tsup.config.ts`), mientras deja las dependencias npm reales
(`@modelcontextprotocol/sdk`, `@supabase/supabase-js`) fuera del bundle,
resueltas normalmente desde `node_modules` en tiempo de ejecución.

`mammoth`/`unpdf` (dependencias transitivas de `@readhub/ai` vía
`embedding.service.ts`) se marcan explícitamente como `external` en
`tsup.config.ts` — `mammoth` usa un patrón `require("fs")` que esbuild no
puede empaquetar en salida ESM (`Dynamic require of "fs" is not
supported`, verificado en un build real). Es el mismo problema, y la misma
solución, que `serverExternalPackages` en `apps/web/next.config.ts`.

`tsc --noEmit` sigue siendo solo para el chequeo de tipos (igual que en el
resto del monorepo) — no genera ningún archivo.
