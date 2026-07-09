// Proveedor de embeddings: Hugging Face Inference API (gratuito) en vez de
// OpenAI — ver lib/ai/embeddings.ts. Valores INACTIVOS conservados para
// revertir fácilmente:
//   export const EMBEDDING_DIMENSIONS = 1536;
//   export const EMBEDDING_MODEL_DEFAULT = "text-embedding-3-small";
//   export const MAX_EMBEDDING_INPUT_CHARS = 20000;

// Debe coincidir con la dimensión fijada para la columna
// article_embeddings.embedding (ver
// supabase/migrations/20260708120010_create_article_embeddings.sql y la
// migración change_embedding_dimension_to_384 que la ajustó al cambiar de
// proveedor). Cambiar de proveedor/modelo de embeddings con otra dimensión
// requiere una migración de esquema (ALTER COLUMN + reindexado), no solo un
// cambio aquí.
export const EMBEDDING_DIMENSIONS = 384;

// sentence-transformers/all-MiniLM-L6-v2: modelo abierto (Apache 2.0), sin
// gating, ampliamente disponible en el nivel gratuito de Hugging Face
// Inference API — ver lib/ai/embeddings.ts.
export const EMBEDDING_MODEL_DEFAULT = "sentence-transformers/all-MiniLM-L6-v2";

// Límite conservador de caracteres para el texto compuesto que se envía al
// proveedor de embeddings. all-MiniLM-L6-v2 tiene max_seq_length=256 tokens
// (muy por debajo de los ~8191 de text-embedding-3-small): con la misma
// heurística de ~4 caracteres por token ya usada en este archivo, 256
// tokens ≈ 1000 caracteres. Truncar aquí evita enviar texto que el modelo
// igualmente descartaría en silencio (sentence-transformers trunca en vez
// de fallar), lo que degradaría la calidad del embedding sin avisar.
export const MAX_EMBEDDING_INPUT_CHARS = 1000;

// Valores por defecto de services/vector-search.service.ts (ver informe
// técnico de la fase de recuperación semántica para la justificación
// completa).
//
// TOP_K: 5 artículos es el punto de partida estándar en sistemas RAG para
// balancear cobertura (suficientes fuentes para fundamentar una respuesta)
// contra ruido (cada resultado de más diluye el contexto que recibirá el
// LLM en una fase posterior). Con un solo chunk por artículo (todavía sin
// chunking real, ver embedding.service.ts), Top-K=5 equivale hoy a "5
// artículos distintos".
export const VECTOR_SEARCH_DEFAULT_TOP_K = 5;

// Cota superior defensiva: evita que un caller pida un match_count
// arbitrariamente grande (coste de cómputo en la base de datos, y más
// adelante, tokens de contexto para el LLM).
export const VECTOR_SEARCH_MAX_TOP_K = 20;

// SIMILARITY_THRESHOLD: similitud coseno mínima (rango de
// match_article_embeddings: ~[-1, 1], 1 = idéntico) para considerar un
// resultado relevante. 0.3 es un punto de partida conservador y "flojo"
// documentado como razonable para text-embedding-3-small: a diferencia de
// embeddings más antiguos, pares de texto no relacionados en este modelo
// ya muestran una similitud base de ~0.1-0.2 por compartir idioma/estructura,
// mientras que pares genuinamente relacionados suelen superar ~0.4. Un
// umbral de 0.3 descarta el ruido de fondo sin ser tan estricto como para
// perder coincidencias válidas pero solo parcialmente relacionadas. Es un
// valor provisional: debe calibrarse empíricamente con contenido y
// consultas reales de ReadHub en cuanto existan (no se pudo hacer en este
// entorno por no contar con OPENAI_API_KEY ni datos de producción).
export const VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD = 0.3;

// Valores por defecto de services/context-builder.service.ts (ver informe
// técnico de la fase de construcción de contexto para la justificación
// completa). Son un segundo filtro, independiente del de
// vector-search.service.ts: la recuperación puede llamarse con un topK más
// generoso (recall) y dejar que el context builder decida, con su propio
// criterio, qué subconjunto realmente vale la pena incluir en el prompt.

// MAX_SOURCES: cantidad máxima de fuentes que entran al prompt final.
// Mismo valor que VECTOR_SEARCH_DEFAULT_TOP_K por la misma razón (cobertura
// vs. ruido), pero es una constante propia porque ambos límites cumplen
// roles distintos y deben poder ajustarse por separado.
export const CONTEXT_BUILDER_DEFAULT_MAX_SOURCES = 5;

// MIN_SIMILARITY: mismo valor y misma justificación que
// VECTOR_SEARCH_DEFAULT_SIMILARITY_THRESHOLD (ver arriba). Se mantiene como
// constante separada para poder endurecerlo en el context builder sin
// afectar el recall de la búsqueda misma.
export const CONTEXT_BUILDER_DEFAULT_MIN_SIMILARITY = 0.3;

// MIN_CONTENT_LENGTH: umbral de "calidad" mínimo (en caracteres, tras
// recortar espacios). Sin un modelo de calidad real (fuera de alcance de
// esta fase), es un filtro deliberadamente conservador que solo descarta
// fragmentos vacíos o casi vacíos (p. ej. un artículo sin documento
// adjunto cuyo único contenido vectorizado fue el título) — no intenta
// juzgar la calidad de contenido genuinamente presente.
export const CONTEXT_BUILDER_MIN_CONTENT_LENGTH = 20;

// MAX_CONTEXT_CHARS: presupuesto total de caracteres para la sección de
// contexto del prompt (suma del contenido de todas las fuentes incluidas,
// antes de las instrucciones y la consulta). No es un límite técnico del
// modelo (Claude admite ventanas de contexto mucho mayores) sino un límite
// de calidad/costo/latencia: 8000 caracteres (~2000 tokens con la misma
// heurística de ~4 caracteres/token usada en MAX_EMBEDDING_INPUT_CHARS)
// alcanza para varias fuentes de tamaño medio sin diluir el prompt con
// texto de relevancia marginal. Explícitamente configurable por llamada
// (no es un límite fijo): cualquier caller puede pasar su propio
// `maxContextChars` en ContextBuilderOptions.
export const CONTEXT_BUILDER_DEFAULT_MAX_CONTEXT_CHARS = 8000;

// Si, al recorrer las fuentes en orden de relevancia, a la última que
// todavía cabe parcialmente en el presupuesto le queda menos de este
// tanto, se descarta completa en vez de incluir un fragmento demasiado
// corto para aportar contexto útil (y potencialmente confuso: una fuente
// citada con una sola frase cortada a la mitad).
export const CONTEXT_BUILDER_MIN_TRUNCATED_SOURCE_CHARS = 200;

// Valores por defecto de lib/ai/completion.ts (integración conversacional).
// Proveedor: Hugging Face Inference API (gratuito) en vez de Claude — ver
// lib/ai/completion.ts. Valores INACTIVOS conservados para revertir
// fácilmente:
//   export const CLAUDE_MODEL_DEFAULT = "claude-opus-4-8";
//   export const CLAUDE_MAX_OUTPUT_TOKENS = 2048;

// meta-llama/Llama-3.1-8B-Instruct, servido a través del router
// OpenAI-compatible de Hugging Face
// (https://router.huggingface.co/v1/chat/completions), sin sufijo de
// proveedor explícito: el router selecciona automáticamente el proveedor
// más rápido disponible para el modelo (política "fastest" por defecto).
// Elegido tras probar varios candidatos con un token real: modelos
// "clásicos" populares como HuggingFaceH4/zephyr-7b-beta,
// Qwen/Qwen2.5-7B-Instruct y mistralai/Mistral-7B-Instruct-v0.3 ya NO
// tienen ningún proveedor de inferencia asociado (Hugging Face fue
// retirando modelos del enrutamiento gratuito). La disponibilidad de
// modelos gratuitos en Hugging Face sigue rotando con el tiempo; si este
// también deja de estar disponible, se reemplaza solo con la variable de
// entorno HUGGINGFACE_CHAT_MODEL, sin tocar código.
export const HUGGINGFACE_CHAT_MODEL_DEFAULT = "meta-llama/Llama-3.1-8B-Instruct";

// Presupuesto de salida para una respuesta RAG (varios párrafos citando
// fuentes numeradas). 1024 es más conservador que el valor usado con Claude
// (2048): los proveedores gratuitos detrás del router de Hugging Face
// suelen tener límites de tasa/latencia más estrictos.
export const HUGGINGFACE_CHAT_MAX_TOKENS = 1024;

// Cota defensiva de longitud para el campo `query` de POST /api/v1/chat
// (revisión técnica final). Antes de este límite, el único chequeo era "no
// vacío": una consulta arbitrariamente larga se enviaba tal cual al
// proveedor de embeddings (coste, y riesgo de exceder su límite de tokens
// de entrada) y luego a Claude como parte del turno `user`. 4000 caracteres
// (~1000 tokens) es generoso para cualquier pregunta legítima en lenguaje
// natural, incluso de varios párrafos, sin dejar de acotar el abuso.
export const CHAT_QUERY_MAX_CHARS = 4000;
