# @readhub/mcp

Servidor MCP (Model Context Protocol) de ReadHub, construido sobre el SDK
oficial [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk).

El servidor expone 10 Tools, 7 Resources (5 URIs fijas + 2 templates) y 5
Prompts sobre ReadHub, todos reutilizando la lógica de negocio ya existente
en `packages/services`/`packages/ai` — ninguno reimplementa nada.

## Tools implementadas

### Consulta de información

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

### Análisis avanzado

| Tool | Descripción | Reutiliza |
|---|---|---|
| `analyze_article_similarity` | Compara un conjunto de 2 a 8 artículos y calcula una matriz de similitud/relación entre ellos ("muy_similar"/"relacionado"/"distinto"). Cubre a la vez "comparar múltiples artículos" y "detectar similitudes y diferencias" — son la misma computación. | `vectorSearchService.searchArticles` (vía `computeSimilarityMatrix`) |
| `find_related_articles` | Dado un artículo, encuentra otros del corpus completo semánticamente relacionados ("más como este"). | `vectorSearchService.searchArticles` |
| `extract_main_themes` | Identifica 3-8 temas que atraviesan un conjunto de artículos (1 a 10), citando en cuáles aparece cada uno. | `generateCompletion` (`@readhub/ai`, vía `getArticleContent`) |
| `generate_global_summary` | Sintetiza un resumen global de 1-2 párrafos que conecta las ideas de varios artículos (no un resumen por artículo — para eso está el Prompt `summarize_article`). | `generateCompletion` (`@readhub/ai`) |
| `build_research_context` | Recupera y cura las fuentes más relevantes de ReadHub para un tema de investigación (búsqueda + selección/presupuesto), sin generar una respuesta final — expone el paso intermedio del pipeline RAG que `ask_readhub` normalmente completa hasta el final. | `vectorSearchService.searchArticles` + `contextBuilderService.buildContext` (`@readhub/ai`) |

Ver "Cómo se construyeron sin duplicar lógica" más abajo para el detalle
técnico de cómo cada una reutiliza infraestructura ya existente (incluida
la búsqueda semántica) sin agregar ninguna consulta nueva a Supabase ni
ninguna lógica de negocio nueva.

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

## Prompts implementados

| Prompt | Argumentos | Propósito |
|---|---|---|
| `summarize_article` | `articleId` | Resumir un artículo en un máximo de 5 puntos clave. |
| `explain_article` | `articleId`, `audience?` | Explicar un artículo de forma didáctica, opcionalmente adaptada a un público (p. ej. "principiante"). |
| `compare_articles` | `articleIdA`, `articleIdB` | Comparar y contrastar dos artículos. |
| `generate_questions` | `articleId`, `count?` (1-10, por defecto 5) | Generar preguntas de comprensión sobre un artículo. |
| `extract_key_concepts` | `articleId` | Extraer los conceptos/términos clave de un artículo con definición breve. |

Nota de terminología: el enunciado de esta fase los llamaba "Skills", pero
en el protocolo MCP no existe ese primitivo — es el nombre de producto para
lo que MCP formaliza como **Prompts**, el tercer primitivo del servidor
junto a Tools y Resources (no confundir con el concepto, no relacionado, de
"Skills" de Claude Code).

### Cómo obtienen contenido sin duplicar Tools ni el pipeline RAG

Cada Prompt llama a `getArticleDetail` (`src/shared/article.ts`) — la misma
función que ya usan la Tool `get_article` y el Resource
`readhub://articles/{id}` — y lo **embebe como contenido `resource`** del
mensaje devuelto (`toEmbeddedArticleResource`, también en `src/shared/
article.ts`), en vez de volver a serializarlo o de intentar obtener el
texto completo del documento (no existe un servicio para eso fuera de la
indexación de embeddings). El texto de instrucción de cada Prompt le indica
además explícitamente al modelo que, si el título/resumen ya incluidos no
alcanzan, use la Tool `semantic_search_articles` (o el Resource del
artículo) para profundizar — así es como estos Prompts "reutilizan el
sistema RAG existente cuando es necesario": delegando la recuperación más
profunda en la infraestructura que ya existe, en vez de que el Prompt la
reimplemente.

`compare_articles` es el único caso con dos artículos: llama a
`getArticleDetail` dos veces (`Promise.all`) y embebe ambos como dos
bloques `resource` separados — la lógica de "comparar" en sí queda para el
modelo, no hay una función `compareArticles` en `src/shared/`.

## Cómo se construyeron las 5 Tools de análisis avanzado sin duplicar lógica

Ninguna de las 5 agrega una consulta nueva a Supabase ni una llamada nueva
al proveedor de IA que no existiera ya — todas recomponen piezas que
`vectorSearchService`/`chatService`/`contextBuilderService` ya exponían por
separado, expuestas ahora también a través de `context.ai`
(`src/context.ts`):

- **No existe un servicio "obtener el contenido indexado de un artículo
  conocido"** (`vectorSearchService` solo busca *por consulta*, no *por
  id*). `getArticleContent` (`src/shared/article.ts`) resuelve esto
  reutilizando `vectorSearchService.searchArticles` con el propio título
  del artículo como consulta y `similarityThreshold: -1` (acepta
  cualquier resultado), quedándose con el resultado cuyo `articleId`
  coincide — el mismo mecanismo que ya usan `search_articles` y
  `semantic_search_articles`, aplicado con el título del artículo en vez
  del texto de un usuario. Si el artículo no está indexado (ver "Known
  data gap" en `CLAUDE.md` — varios artículos sembrados nunca tuvieron un
  documento real en Storage) o el proveedor de embeddings falla, degrada
  a título+resumen en vez de propagar el error.
- **No existe un servicio "comparar dos embeddings"**. `computeSimilarityMatrix`
  (`src/shared/similarity.ts`) reutiliza el mismo mecanismo de arriba para
  cada artículo del conjunto, conservando las puntuaciones de similitud
  hacia los demás artículos del conjunto — usado por
  `analyze_article_similarity` (matriz completa) y, de forma más simple,
  por `find_related_articles` (ranking contra todo el corpus).
- **`extract_main_themes` y `generate_global_summary`** no llaman a
  `chatService.ask` (que además dispararía una búsqueda semántica nueva a
  partir del texto de la instrucción, no de los artículos ya elegidos por
  quien llama) — llaman directamente a `generateCompletion`
  (`@readhub/ai/completion`, expuesto vía `context.ai`), el mismo
  primitivo de bajo nivel que `chatService.ask` ya usa internamente, con
  un prompt de sistema propio para cada tarea (no `RAG_SYSTEM_INSTRUCTIONS`,
  que es específico de preguntas-y-respuestas con citas).
- **`build_research_context`** expone el paso intermedio del pipeline RAG:
  `vectorSearchService.searchArticles` + `contextBuilderService.buildContext`
  (`@readhub/ai/context-builder.service`, también vía `context.ai`) — las
  dos piezas que `chatService.ask` ya combina internamente antes de
  generar una respuesta — sin el paso final de generación. Es la
  diferencia con `ask_readhub`: esta Tool entrega fuentes ya
  seleccionadas y citables para que quien investiga razone por su cuenta,
  en vez de comprometerse a una respuesta ya sintetizada.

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
  context.ts        # createMcpContext(): construye el cliente Supabase admin,
                   # expone los 7 servicios de @readhub/services, el
                   # validador de @readhub/shared, y (context.ai)
                   # generateCompletion + contextBuilderService.buildContext
                   # de @readhub/ai. Se invoca por Tool call, no al
                   # arrancar el servidor.
  lib/
    errors.ts            # getErrorMessage local (no compartida — ver más abajo)
    tool-result.ts         # toolResult/toolError — envoltura {content,
                       # structuredContent}/{content, isError} común a
                       # las 10 Tools
    safe.ts                # safeOrEmpty — usado por los callbacks `list`
                       # de los ResourceTemplate (ver "Por qué
                       # resources/list no puede fallar por completo")
  shared/
    article.ts          # toArticleSummary/getArticleDetail/
                       # requireArticleDetail/toEmbeddedArticleResource/
                       # getArticleContent/formatArticlesForAnalysis/
                       # resolveArticlesOrMissing — usados por Tools,
                       # Resources Y Prompts de artículos (ninguno vuelve
                       # a componer estos campos por su cuenta)
    authors.ts           # listAuthors/getAuthorDetail — usados solo por
                       # Resources (no hay Tool ni Prompt de autores todavía)
    stats.ts              # getReadHubStats — usado por el Resource de stats
    similarity.ts          # computeSimilarityMatrix — usado por
                       # analyze_article_similarity y find_related_articles
  tools/
    index.ts          # registerTools(server, createContext) — registra las 10
    list-articles.ts
    get-article.ts
    search-articles.ts
    semantic-search-articles.ts
    ask-readhub.ts
    analyze-article-similarity.ts
    find-related-articles.ts
    extract-main-themes.ts
    generate-global-summary.ts
    build-research-context.ts
  resources/
    index.ts            # registerResources(server, createContext) — registra las 5 áreas
    info.ts
    articles.ts           # colección + template readhub://articles/{id}
    authors.ts             # colección + template readhub://authors/{authorId}
    categories.ts
    stats.ts
  prompts/
    index.ts            # registerPrompts(server, createContext) — registra los 5
    summarize-article.ts
    explain-article.ts
    compare-articles.ts
    generate-questions.ts
    extract-key-concepts.ts
```

Cada Tool, cada área de Resources y cada Prompt vive en su propio archivo
(mismo principio que `packages/services`: un archivo por responsabilidad).
Las Tools siguen el patrón `inputSchema`/`outputSchema` en Zod,
`annotations` (`readOnlyHint`, `idempotentHint`, `openWorldHint`), y un
handler que llama a `createContext()`, delega en
`context.services.*`/`src/shared/*`, y
devuelve tanto `content` (texto legible) como `structuredContent` (forma
tipada). Los Resources devuelven `{ contents: [{ uri, mimeType:
"application/json", text }] }`, y las plantillas (`ResourceTemplate`)
además un callback `list` que enumera instancias concretas. Los Prompts
siguen el patrón `argsSchema` en Zod (siempre `z.string()` — a diferencia
de las Tools, los argumentos de un Prompt llegan como string por el
protocolo) y devuelven `{ description?, messages: [...] }`, donde cada
mensaje puede ser texto o un `resource` embebido (ver más abajo). Agregar
una Tool, un Resource o un Prompt nuevo es un archivo más y una línea en el
`index.ts` correspondiente, sin tocar los demás.

### Por qué `src/shared/` y no repetir la composición en cada Tool/Resource/Prompt

`get_article` (Tool), `readhub://articles/{id}` (Resource) y los 5 Prompts
devuelven/embeben exactamente la misma información del mismo artículo —
todos llaman a `getArticleDetail` en `src/shared/article.ts` en vez de
volver a componer `getArticleById` + `getAuthorDisplayName` +
`getViewsCount` + `getLikesCount` cada uno por su lado. Mismo criterio para
`listAuthors`/`getAuthorDetail` (`src/shared/authors.ts`) y
`getReadHubStats` (`src/shared/stats.ts`): ninguno de los dos existe
todavía como Tool ni Prompt, pero viven en `src/shared/` (no dentro de
`resources/`) para poder reutilizarse el día que sí exista una.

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

Depende de `@readhub/ai`, `@readhub/config`, `@readhub/database`,
`@readhub/services`, `@readhub/shared` y `@readhub/types`. `@readhub/ai`
pasó a ser dependencia directa en la fase de análisis avanzado (antes
llegaba solo transitivamente vía `@readhub/services`): `context.ts` ahora
importa `generateCompletion` y `contextBuilderService` directamente para
exponerlos vía `context.ai`. No importa nada de `apps/web`, ni al revés:
ambas apps son consumidoras independientes de los mismos `packages/*`.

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

## Revisión de arquitectura

Tras la fase de análisis avanzado (10 Tools) se hizo una revisión completa
del servidor: registro de Tools/Resources/Prompts, duplicación de código,
reutilización de `packages/*`, y alineación con las prácticas actuales del
SDK. Cambios aplicados (ninguno cambia el comportamiento observable, solo
la organización interna — verificado con las mismas pruebas end-to-end de
las fases anteriores):

- **`src/lib/tool-result.ts`** (`toolResult`/`toolError`): las 10 Tools
  repetían la misma envoltura `{content, structuredContent}` /
  `{content, isError: true}` en cada retorno. Ahora la construyen una sola
  vez.
- **`src/lib/safe.ts`** (`safeOrEmpty`): los callbacks `list` de
  `readhub://articles/{id}` y `readhub://authors/{authorId}` tenían el
  mismo `try { ... } catch { return { resources: [] } }` por separado.
- **`src/shared/article.ts`**: `requireArticleDetail` (obtiene un artículo
  o lanza `McpError` — usado por los 4 Prompts de un solo artículo y por
  el Resource `readhub://articles/{id}`, que repetían ese mismo chequeo) y
  `resolveArticlesOrMissing` (resuelve una lista de ids con
  `getArticleDetail`/`getArticleContent` y separa encontrados de
  faltantes — usado por `analyze_article_similarity`,
  `extract_main_themes` y `generate_global_summary`, que repetían la misma
  lógica de "único + faltantes" con el mismo mensaje de error).
- **Metadata del servidor** (`server.ts`): se agregó `title`,
  `description` e `instructions` (`ServerOptions.instructions`, el campo
  del SDK pensado para orientar a un cliente que recién se conecta sobre
  las 20 capacidades disponibles) — antes solo se pasaba `name`/`version`.
  Versión subida de `0.0.1` a `0.1.0` (primer conjunto de capacidades
  completo, sin significado semántico previo).

Qué **no** se tocó, a propósito: `compare_articles` (Prompt) sigue con su
propio manejo de dos artículos en vez de usar `requireArticleDetail` (su
mensaje de error combina ambos ids, no es un simple wrapper de un solo
artículo); `context.services.{auth,comment,storage,embedding}` y
`context.validators.article` siguen sin usarse por ninguna Tool/Resource/
Prompt todavía — es cableado deliberadamente preparado para capacidades
futuras (publicar artículos, comentar), no código muerto a eliminar.

`tsc --noEmit` sigue siendo solo para el chequeo de tipos (igual que en el
resto del monorepo) — no genera ningún archivo.
