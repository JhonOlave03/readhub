"use client"

import * as React from "react"

import { FormField } from "@/components/forms/FormField"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

interface LoginFormValues {
  email: string
  password: string
}

interface LoginFormProps {
  onSubmit: (values: LoginFormValues) => void
  loading?: boolean
  error?: string | null
}

function LoginForm({ onSubmit, loading = false, error }: LoginFormProps) {
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")

  React.useEffect(() => {
    if (error) setPassword("")
  }, [error])

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit({ email, password })
      }}
    >
      <FormField id="login-email" label="Correo electrónico" required>
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </FormField>

      <FormField id="login-password" label="Contraseña" required>
        <Input
          id="login-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </FormField>

      {error && (
        <p className="text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" disabled={loading} className="mt-2 w-full">
        {loading ? "Iniciando sesión..." : "Iniciar sesión"}
      </Button>
    </form>
  )
}

export { LoginForm }
export type { LoginFormValues }
