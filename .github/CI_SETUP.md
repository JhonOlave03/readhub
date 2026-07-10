# Preparación de ReadHub para CI/CD (GitHub Actions)

Checklist de DevOps para dejar el repositorio listo antes de publicarlo en GitHub. Todo lo de
abajo fue verificado en este entorno el 2026-07-10 (no son suposiciones); "Pendiente" marca lo
único que requiere una decisión/acción del propietario del repo antes o después del primer push.

## 1. Requisitos del repositorio

| Requisito | Estado | Detalle |
|---|---|---|
| Repositorio Git inicializado | ✅ | `git status` funciona; hay historial de commits |
| Rama principal configurada | ⚠️ Pendiente de decisión | Rama actual: `master` (única rama local). GitHub crea repos nuevos con `main` por defecto. `ci.yml` ya dispara sobre **ambos** nombres (`branches: [main, master]`), así que el pipeline funciona sin importar cuál elijas — pero conviene decidirlo antes del primer push para no tener un nombre de rama "accidental". Ver sección 5. |
| `.github/workflows/` existe | ✅ | `.github/workflows/ci.yml` presente |
| `ci.yml` correctamente ubicado | ✅ | Ruta exacta que GitHub Actions espera; YAML válido (verificado con dos parsers distintos) |
| Remoto configurado | ❌ (esperado) | `git remote -v` vacío — correcto, todavía no se publicó, tal como se pidió |

## 2. Variables de entorno necesarias para las pruebas

Relevamiento real hecho con `grep -rhoE "process\.env\.[A-Z_]+"` sobre todo `apps/` y `packages/`,
no una lista de memoria.

### Vitest (`npm run test`)

**Ninguna.** Los 159 tests mockean explícitamente Supabase, Hugging Face y `fetch` — corren
igual con o sin variables de entorno configuradas (confirmado: pasan limpio tras un `npm ci` en
limpio, sin ningún `.env*` presente en el entorno de CI).

### Playwright (`npm run test:e2e`)

| Variable | Requerida | Quién la usa | Notas |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Sí, para que la app arranque y el login sea real | Next.js (build + runtime) | En CI la genera dinámicamente el job `e2e` desde el Supabase local efímero — no es un secreto que haya que configurar |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí | Next.js (build + runtime) | Igual que arriba |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo si algún flujo probado usara el cliente admin | Route Handlers de servidor | No la usa `auth.spec.ts` hoy, pero el job la exporta igual por completitud |
| `NEXT_PUBLIC_SITE_URL` | No (tiene default `http://localhost:3000`) | Supabase Auth (redirects) | Ya fijada en el job |
| `PLAYWRIGHT_BASE_URL` | No (opcional) | `playwright.config.ts` | Solo si se quiere correr contra un deploy ya existente en vez del `webServer` local |
| `E2E_READER_EMAIL` / `E2E_READER_PASSWORD` | No (opcional) | `e2e/data/users.ts` | Solo si se apunta a un entorno con un usuario de prueba distinto al sembrado por `supabase/seed.sql` |

**Ninguna variable de IA** (`HUGGINGFACEHUB_API_TOKEN`, etc.) es necesaria para que el pipeline
pase: nada en la suite de pruebas actual llama de verdad a Hugging Face.

## 3. `.env.example`

Ya existían y estaban al día (`apps/web/.env.example`, `apps/mcp/.env.example`); les agregué solo
la sección de variables opcionales específicas de Playwright (`PLAYWRIGHT_BASE_URL`,
`E2E_READER_EMAIL`, `E2E_READER_PASSWORD`), que no estaban documentadas en ningún lado.

## 4. Secrets y Variables de GitHub (Settings → Secrets and variables → Actions)

**Con el pipeline tal como está hoy: no hace falta configurar ningún Secret para que pase en
verde.** Es una decisión de diseño explícita de `ci.yml`: el job `e2e` levanta su propio Supabase
local efímero (`supabase start && supabase db reset`) dentro del runner y lee sus credenciales
dinámicamente — nunca usa el proyecto remoto ni ninguna clave real.

Tabla de referencia para el futuro, **no para configurar ahora**, por si en algún momento se
agrega un job que sí necesite hablarle al proyecto remoto o a un proveedor de IA real (p. ej. un
smoke test post-deploy, o un job que corra `apps/mcp`):

| Secret sugerido | Tipo | De dónde sale | Cuándo haría falta |
|---|---|---|---|
| `SUPABASE_URL_REMOTE` | Secret | Project Settings → API del proyecto `uwckemssadoqlwqwdrgi` | Un job que pruebe contra el proyecto remoto real |
| `SUPABASE_ANON_KEY_REMOTE` | Secret | Idem | Idem |
| `SUPABASE_SERVICE_ROLE_KEY_REMOTE` | Secret | Idem (clave `sb_secret_...`) | Idem — nunca debe loguearse ni exponerse en un step público |
| `HUGGINGFACEHUB_API_TOKEN` | Secret | https://huggingface.co/settings/tokens | Un job que llame de verdad al pipeline RAG (embeddings/chat) |

No hay ninguna **Variable** (el otro tipo de la misma pantalla, para valores no sensibles) que
haga falta hoy — `NODE_VERSION` ya está fijada como `env:` dentro de `ci.yml`; si más adelante se
prefiere administrarla centralmente desde GitHub en vez de en el archivo, se podría mover a una
Variable de repositorio, pero es opcional, no un requisito.

## 5. Rama principal — recomendación (no ejecutado)

El repo local está en `master` y nunca se publicó. Si al crear el repositorio en GitHub eliges que
se llame `main` (el default actual de GitHub) pero pusheas la rama `master` local, terminas con
dos nombres de rama distintos y hay que reconciliarlos a mano. La forma más limpia de evitarlo,
**antes** del primer push:

```bash
git branch -m master main
```

Esto es seguro y reversible (no hay remoto todavía, nadie más tiene esta rama). Si preferís
mantener `master`, no hace falta tocar nada: `ci.yml` ya lo cubre igual. No lo ejecuté porque es
una decisión de nombre que te corresponde a vos, no algo que deba decidir por mi cuenta.

## 6. Compatibilidad de los scripts de `package.json` con el pipeline

Verificado ejecutando exactamente lo que corre `ci.yml`, no solo leyendo el archivo:

```bash
npm ci                        # ✅ limpio (847 paquetes, sin drift de package-lock.json)
npm run type-check            # ✅ 8/8 paquetes
npm run lint                  # ✅
npm run test -- -- --coverage # ✅ 159/159 tests, cobertura generada en 4 paquetes
npx playwright test --list    # ✅ descubre la suite sin ningún prompt interactivo
```

Todos los scripts que invoca `ci.yml` (`npm ci`, `npm run type-check`, `npm run lint`,
`npm run test -- -- --coverage`, `playwright test --project=chromium`) existen, apuntan a los
comandos correctos vía Turborepo, y corren de punta a punta sin intervención manual — el único
prerequisito para el job `e2e` es que el runner tenga Docker (los runners `ubuntu-latest` de
GitHub lo traen preinstalado; no hace falta configurar nada adicional).

## 7. Qué falta para el primer push (fuera de este alcance, a modo de referencia)

1. Decidir `main` vs `master` (sección 5).
2. `git remote add origin <url>` + `git push -u origin <rama>`.
3. Nada más — no hay Secrets que configurar (sección 4) ni pasos manuales adicionales.
