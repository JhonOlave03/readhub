import { HUGGINGFACE_CHAT_MAX_TOKENS, HUGGINGFACE_CHAT_MODEL_DEFAULT } from "@/lib/constants/ai"

// Único punto del proyecto que conoce la API concreta del modelo de
// lenguaje. Mismo patrón que lib/ai/embeddings.ts para el proveedor de
// embeddings: chat.service.ts llama a `generateCompletion(system,
// userMessage)` sin conocer el SDK/endpoint, los nombres de modelo ni la
// forma de la respuesta — cambiar de proveedor solo requiere reescribir
// este archivo, como se hizo aquí (Claude -> Hugging Face).
interface GenerateCompletionResult {
  text: string
  model: string
  stopReason: string | null
}

// INACTIVO — implementación original con Claude (SDK @anthropic-ai/sdk).
// Conservada comentada para revertir sin reescribirla: para reactivarla,
// descomentar este bloque, volver a comentar el bloque de Hugging Face de
// abajo, y restaurar CLAUDE_MODEL_DEFAULT/CLAUDE_MAX_OUTPUT_TOKENS en
// lib/constants/ai.ts.
//
// import Anthropic from "@anthropic-ai/sdk"
//
// let client: Anthropic | null = null
//
// function getClient(): Anthropic {
//   if (client) return client
//
//   const apiKey = process.env.ANTHROPIC_API_KEY
//   if (!apiKey) {
//     throw new Error(
//       "ANTHROPIC_API_KEY no está configurada. Es requerida para generar respuestas."
//     )
//   }
//
//   client = new Anthropic({ apiKey })
//   return client
// }
//
// async function generateCompletion(
//   systemPrompt: string,
//   userMessage: string
// ): Promise<GenerateCompletionResult> {
//   const model = process.env.ANTHROPIC_MODEL || CLAUDE_MODEL_DEFAULT
//
//   const response = await getClient().messages.create({
//     model,
//     max_tokens: CLAUDE_MAX_OUTPUT_TOKENS,
//     thinking: { type: "adaptive" },
//     system: systemPrompt,
//     messages: [{ role: "user", content: userMessage }],
//   })
//
//   if (response.stop_reason === "refusal") {
//     return {
//       text: "No fue posible generar una respuesta para esta consulta.",
//       model: response.model,
//       stopReason: response.stop_reason,
//     }
//   }
//
//   const textBlock = response.content.find((block) => block.type === "text")
//   if (!textBlock || textBlock.type !== "text") {
//     throw new Error(
//       "Respuesta inválida del modelo: no se encontró contenido de texto."
//     )
//   }
//
//   return {
//     text: textBlock.text,
//     model: response.model,
//     stopReason: response.stop_reason,
//   }
// }

// ACTIVO — Hugging Face Inference API (nivel gratuito), a través del router
// compatible con el formato de OpenAI Chat Completions
// (https://router.huggingface.co/v1/chat/completions): misma forma de
// solicitud/respuesta (`messages`, `choices[0].message.content`,
// `finish_reason`) para cualquier modelo servido detrás del router. A
// diferencia de feature-extraction (ver lib/ai/embeddings.ts), Hugging Face
// SÍ documenta este endpoint como estable para fetch directo sin su SDK —
// confirmado en la documentación oficial de Inference Providers.
const HUGGINGFACE_CHAT_COMPLETIONS_URL = "https://router.huggingface.co/v1/chat/completions"

interface HuggingFaceChatCompletionResponse {
  model?: string
  choices?: Array<{
    message?: { content?: string }
    finish_reason?: string | null
  }>
}

async function generateCompletion(
  systemPrompt: string,
  userMessage: string
): Promise<GenerateCompletionResult> {
  const apiKey = process.env.HUGGINGFACEHUB_API_TOKEN
  if (!apiKey) {
    throw new Error(
      "HUGGINGFACEHUB_API_TOKEN no está configurada. Es requerida para generar respuestas."
    )
  }

  const model = process.env.HUGGINGFACE_CHAT_MODEL || HUGGINGFACE_CHAT_MODEL_DEFAULT

  const response = await fetch(HUGGINGFACE_CHAT_COMPLETIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: HUGGINGFACE_CHAT_MAX_TOKENS,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
    }),
  })

  if (!response.ok) {
    const errorBody = await response.text()
    throw new Error(
      `Error del proveedor de completions (HTTP ${response.status}): ${errorBody}`
    )
  }

  const payload = (await response.json()) as HuggingFaceChatCompletionResponse
  const text = payload.choices?.[0]?.message?.content

  if (!text) {
    throw new Error(
      "Respuesta inválida del modelo: no se encontró contenido de texto."
    )
  }

  return {
    text,
    model: payload.model ?? model,
    stopReason: payload.choices?.[0]?.finish_reason ?? null,
  }
}

export { generateCompletion }
export type { GenerateCompletionResult }
