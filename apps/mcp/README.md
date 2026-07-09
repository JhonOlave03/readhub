# @readhub/mcp

Servidor MCP (Model Context Protocol) de ReadHub, construido sobre el SDK
oficial [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk).

El servidor expone 5 Tools y 7 Resources (5 URIs fijas + 2 templates) de
consulta de información sobre ReadHub, todos reutilizando la lógica de
negocio ya existente en `packages/services` — ninguno reimplementa nada.
Prompts sigue reservado, sin implementar.

## Tools implementadas

| Tool | Descripción | Servicio reutilizado |
|---|---|---|
| `list_articles` | Lista los artículos públicos, del más reciente al más antiguo. | `articleService.listPublicArticles` + `getAuthorDisplayName` |
| `get_article` | Metadatos de un artículo por id (título, resumen, autor, vistas, likes). No cuenta una visualización — es solo lectura para un cliente MCP, no la apertura real del artículo por un usuario. | `articleService.{getArticleById,getAuthorDisplayName,getViewsCount,getLikesCount}` |
| `search_articles` | Busca por coincidencia literal de texto en título/resumen. No existe (ni se agregó) un servicio de búsqueda por texto: filtra en memoria sobre el listado completo de artículos públicos — cero consultas nuevas. | `articleService.listPublicArticles` (+ filtro en la Tool) |
| `semantic_search_articles` | Búsqueda por significado usando la infraestructura de embeddings (pgvector) ya existente. | `vectorSearchService.searchArticles` |
| `ask_readhub` | Responde preguntas en lenguaje natural con el pipeline RAG completo (búsqueda semántica + generación con fuentes citadas). | `chatService.ask` |

`search_articles` (texto literal) y `semantic_search_articles` (por
significado) son deliberadamente dos Tools separadas: la primera no toca la
base de datos vectorial, la segunda sí — un cliente MCP puede elegir cuál
necesita según si busca una palabra exacta o un concepto.

## Resources implementados

| URI | Descripción | Servicio reutilizado |
|---|---|---|
| `readhub://info` | Información general de ReadHub (qué es, capacidades, Resources disponibles). Estático — no toca Supabase. | — |
| `readhub://articles` | Colección completa de artículos públicos. | `articleService.listPublicArticles` |
| `readhub://articles/{id}` | Detalle de un artículo (misma forma que la Tool `get_article` — ambos llaman a `getArticleDetail`). No cuenta una visualización. | `articleService.{getArticleById,getAuthorDisplayName,getViewsCount,getLikesCount}` |
| `readhub://authors` | Autores con al menos un artículo público, y su cantidad de artículos. | `articleService.listPublicArticles` (+ derivación, ver más abajo) |
| `readhub://authors/{authorId}` | Nombre y artículos públicos de un autor. | `articleService.listPublicArticles` (+ derivación) |
| `readhub://categories` | Categorías/etiquetas de ReadHub. **Vacío a propósito** — ver nota abajo. | — |
| `readhub://stats` | Totales agregados: artículos, autores, vistas, me gusta. | `articleService.{listPublicArticles,getViewsCount,getLikesCount}` |

`readhub://articles/{id}` y `readhub://authors/{authorId}` son
`ResourceTemplate`s: su callback `list` enumera cada instancia concreta
(cada artículo/autor real) como entrada navegable en `resources/list`,
además de responder a `resources/templates/list` con el patrón de URI.

### Por qué no hay servicio de "listar autores" ni de "estadísticas"

No existen (ni se agregaron) `authorService.listAll()` ni una función de
estadísticas agregadas: `profiles` no tiene política RLS de SELECT pública
y no hay ninguna función agregada para enumerar perfiles (a diferencia de
`get_author_display_name`, que resuelve un id ya conocido). `src/shared/
authors.ts` y `src/shared/stats.ts` derivan ambos Resources componiendo
`articleService.listPublicArticles` + `getAuthorDisplayName` +
`getViewsCount`/`getLikesCount` (ya existentes) — cero consultas nuevas,
cero política de acceso nueva. `stats` es O(N) llamadas por artículo
público; aceptable al tamaño actual de ReadHub, con una nota en el código
señalando que debería convertirse en una función agregada
`SECURITY DEFINER` (como `get_article_views_count`) si el volumen crece.

### Por qué `readhub://categories` está vacío

ReadHub no tiene categorías ni etiquetas en el modelo de datos: `articles`
no tiene columna `category`/`tags` (la única mención existente es en
`packages/ai/src/embeddings.ts`, que ya acepta esos campos como opcionales
"para no requerir cambios cuando se agreguen en una fase posterior" — pero
esa fase no llegó todavía). En vez de inventar aquí una taxonomía nueva
—lo que sería lógica de negocio nueva, no una reutilización de algo
existente—, el Resource está registrado y devuelve `{ categories: [], note:
"..." }`: la misma forma que tendría con datos reales, para que agregar la
columna en el futuro solo implique cambiar el cuerpo de
`resources/categories.ts`, no su registro ni su URI.

## Estructura

```
src/
  index.ts        # punto de entrada: crea el servidor, conecta el transporte
                   # stdio y arranca. Redirige console.log/info/debug a
                   # stderr para TODO el proceso (ver "Nota sobre stdio"
                   # abajo) — stdout es el canal del protocolo JSON-RPC.
  server.ts        # createServer(): instancia McpServer y pasa la fábrica
                   # de contexto (createMcpContext, sin invocar) a los tres
                   # registradores de abajo.
  context.ts        # createMcpContext(): construye el cliente Supabase admin
                   # y expone los 7 servicios de @readhub/services + el
                   # validador de @readhub/shared. Se invoca por Tool call,
                   # no al arrancar el servidor.
  lib/errors.ts      # getErrorMessage local (no compartida — ver más abajo)
  shared/
    article.ts          # toArticleSummary/getArticleDetail — usados por
                       # Tools Y Resources de artículos (ninguno de los
                       # dos vuelve a componer estos campos por su cuenta)
    authors.ts           # listAuthors/getAuthorDetail — usados solo por
                       # Resources (no hay Tool de autores todavía)
    stats.ts              # getReadHubStats — usado por el Resource de stats
  tools/
    index.ts          # registerTools(server, createContext) — registra las 5
    list-articles.ts
    get-article.ts
    search-articles.ts
    semantic-search-articles.ts
    ask-readhub.ts
  resources/
    index.ts            # registerResources(server, createContext) — registra las 5 áreas
    info.ts
    articles.ts           # colección + template readhub://articles/{id}
    authors.ts             # colección + template readhub://authors/{authorId}
    categories.ts
    stats.ts
  prompts/index.ts      # registerPrompts(server, createContext) — no-op reservado
```

Cada Tool y cada área de Resources vive en su propio archivo (mismo
principio que `packages/services`: un archivo por responsabilidad). Las
Tools siguen el patrón `inputSchema`/`outputSchema` en Zod, `annotations`
(`readOnlyHint`, `idempotentHint`, `openWorldHint`), y un handler que llama
a `createContext()`, delega en `context.services.*`/`src/shared/*`, y
devuelve tanto `content` (texto legible) como `structuredContent` (forma
tipada). Los Resources devuelven `{ contents: [{ uri, mimeType:
"application/json", text }] }`, y las plantillas (`ResourceTemplate`)
además un callback `list` que enumera instancias concretas. Agregar una
Tool o un Resource nuevo es un archivo más y una línea en el `index.ts`
correspondiente, sin tocar los demás.

### Por qué `src/shared/` y no repetir la composición en cada Tool/Resource

`get_article` (Tool) y `readhub://articles/{id}` (Resource) devuelven
exactamente la misma información del mismo artículo — ambos llaman a
`getArticleDetail` en `src/shared/article.ts` en vez de volver a componer
`getArticleById` + `getAuthorDisplayName` + `getViewsCount` +
`getLikesCount` cada uno por su lado. Mismo criterio para `listAuthors`/
`getAuthorDetail` (`src/shared/authors.ts`) y `getReadHubStats`
(`src/shared/stats.ts`): ninguno de los dos existe todavía como Tool, pero
viven ahí (no dentro de `resources/`) para poder reutilizarse el día que sí
exista una.

### Por qué `resources/list` no puede fallar por completo

Las plantillas `readhub://articles/{id}` y `readhub://authors/{authorId}`
enumeran instancias concretas en su callback `list` — que consulta
Supabase. `resources/list` invoca esos callbacks junto con los Resources
estáticos; si uno de ellos falla (p. ej. sin credenciales configuradas), el
callback devuelve `{ resources: [] }` en vez de propagar el error, para que
`readhub://info` y el resto de Resources que sí pueden responder sigan
siendo listables — un problema de credenciales no debe volver invisible
todo el servidor, mismo principio que ya aplica el contexto perezoso de las
Tools (ver más abajo).

### Por qué el contexto se construye por-llamada, no al arrancar

`createMcpContext()` construye el cliente Supabase admin
(`@readhub/database/admin`) — necesita `NEXT_PUBLIC_SUPABASE_URL` y
`SUPABASE_SERVICE_ROLE_KEY`. `server.ts` pasa la función `createMcpContext`
en sí, no su resultado: cada handler la invoca recién cuando el cliente MCP
llama a esa Tool. Así el servidor arranca correctamente incluso sin esas
credenciales configuradas, y solo falla (de forma controlada, como un
resultado de Tool con `isError: true`) si de verdad se invoca una
capacidad que las necesita — no crashea el proceso entero.

### Nota sobre stdio: por qué se redirige console.log

Verificado con un test real: `@huggingface/inference` (usada
transitivamente por `@readhub/ai/embeddings`, en `semantic_search_articles`
y `ask_readhub`) escribe líneas informativas ("Defaulting to 'auto'...")
directo a **stdout** con `console.log` — no es algo que este proyecto
controle. Como stdout es el canal exclusivo del protocolo JSON-RPC,
`index.ts` redirige `console.log`/`console.info`/`console.debug` a stderr
para todo el proceso, antes de conectar el transporte. Es una defensa
general (cualquier dependencia futura con el mismo problema queda cubierta
también), no un parche puntual.

## Variables de entorno

Ver `.env.example`. Solo necesarias para invocar Tools o leer Resources (no
para que el servidor arranque, ni para `tools/list`/`resources/list` —
`readhub://info` y `readhub://categories` funcionan incluso sin
credenciales): `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`
(todas las Tools; todos los Resources salvo `readhub://info` y
`readhub://categories`) y `HUGGINGFACEHUB_API_TOKEN`
(`semantic_search_articles`, `ask_readhub`).

## Integración con el monorepo

Depende de `@readhub/config`, `@readhub/database`, `@readhub/services`,
`@readhub/shared` y `@readhub/types` — no de `@readhub/ai` directamente
(llega transitivamente vía `@readhub/services`). No importa nada de
`apps/web`, ni al revés: ambas apps son consumidoras independientes de los
mismos `packages/*`.

`lib/errors.ts` es deliberadamente una utilidad local, no una extracción a
`packages/shared`: es formateo genérico de errores para los handlers de
Tools de esta app, no lógica de negocio de ReadHub — `apps/web` tiene su
propio equivalente en `lib/utils.ts`, y mantenerlos separados es
justamente lo que preserva el desacople entre ambas apps.

**`zod` está fijado a la `3.25.76`** (no la última v4), a propósito:
`@modelcontextprotocol/sdk` y otras dependencias del monorepo
(`@anthropic-ai/sdk`, `shadcn`) ya resuelven esa versión exacta; instalar
una v4 aparte producía dos instalaciones de zod físicamente distintas en
`node_modules`, y TypeScript trataba sus tipos (`ZodString`, etc.) como
incompatibles entre sí. Fijar la misma versión que ya está deduplicada en
la raíz del monorepo lo resuelve sin parches.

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

`mammoth`/`unpdf` (dependencias transitivas de `@readhub/ai`) se marcan
explícitamente como `external` en `tsup.config.ts` — `mammoth` usa un
patrón `require("fs")` que esbuild no puede empaquetar en salida ESM
(`Dynamic require of "fs" is not supported`, verificado en un build real).
Es el mismo problema, y la misma solución, que `serverExternalPackages` en
`apps/web/next.config.ts`.

`tsc --noEmit` sigue siendo solo para el chequeo de tipos (igual que en el
resto del monorepo) — no genera ningún archivo.
