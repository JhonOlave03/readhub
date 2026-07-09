"use client"

import * as React from "react"
import { SendHorizontal } from "lucide-react"

import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface ChatInputProps {
  onSend: (query: string) => void
  loading?: boolean
  className?: string
}

function ChatInput({ onSend, loading = false, className }: ChatInputProps) {
  const [value, setValue] = React.useState("")

  function handleSubmit() {
    const trimmed = value.trim()
    if (!trimmed || loading) return
    onSend(trimmed)
    setValue("")
  }

  return (
    <form
      className={cn("flex items-end gap-2", className)}
      onSubmit={(event) => {
        event.preventDefault()
        handleSubmit()
      }}
    >
      <Textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          // Enter envía; Shift+Enter inserta un salto de línea.
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault()
            handleSubmit()
          }
        }}
        placeholder="Pregúntale algo a ReadHub..."
        rows={1}
        disabled={loading}
        className="max-h-40 min-h-10 resize-none py-2"
        aria-label="Escribe tu consulta para el asistente"
      />
      <Button
        type="submit"
        size="icon"
        disabled={loading || !value.trim()}
        aria-label="Enviar consulta"
      >
        <SendHorizontal />
      </Button>
    </form>
  )
}

export { ChatInput }
