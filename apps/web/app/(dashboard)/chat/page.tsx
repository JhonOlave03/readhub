"use client"

import { useChat } from "@/hooks/useChat"
import { ChatWindow } from "@/components/chat/ChatWindow"
import { Container } from "@/components/layout/Container"

export default function ChatPage() {
  const { messages, loading, sendMessage } = useChat()

  return (
    <Container
      variant="content"
      className="flex flex-col gap-4 py-6 sm:gap-6 sm:py-8"
    >
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-foreground">Asistente ReadHub</h1>
        <p className="text-sm text-muted-foreground">
          Consulta el conocimiento publicado en ReadHub en lenguaje natural.
        </p>
      </div>
      <ChatWindow messages={messages} loading={loading} onSend={sendMessage} />
    </Container>
  )
}
