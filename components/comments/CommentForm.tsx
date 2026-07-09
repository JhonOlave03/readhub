"use client"

import * as React from "react"

import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"

interface CommentFormProps {
  onSubmit: (content: string) => void
  loading?: boolean
  placeholder?: string
}

function CommentForm({
  onSubmit,
  loading = false,
  placeholder = "Escribe un comentario...",
}: CommentFormProps) {
  const [content, setContent] = React.useState("")

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (!content.trim()) return
        onSubmit(content.trim())
        setContent("")
      }}
    >
      <Textarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder={placeholder}
        disabled={loading}
        required
      />
      <Button
        type="submit"
        disabled={loading || !content.trim()}
        className="self-end"
      >
        {loading ? "Publicando..." : "Comentar"}
      </Button>
    </form>
  )
}

export { CommentForm }
