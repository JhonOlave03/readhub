"use client"

import * as React from "react"

import { FormField } from "@/components/forms/FormField"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

interface RegisterFormValues {
  email: string
  birthDate: string
  phone: string
  password: string
}

interface RegisterFormProps {
  onSubmit: (values: RegisterFormValues) => void
  loading?: boolean
  error?: string | null
  fieldErrors?: Partial<Record<keyof RegisterFormValues, string>>
}

function RegisterForm({
  onSubmit,
  loading = false,
  error,
  fieldErrors,
}: RegisterFormProps) {
  const [values, setValues] = React.useState<RegisterFormValues>({
    email: "",
    birthDate: "",
    phone: "",
    password: "",
  })

  function updateField<K extends keyof RegisterFormValues>(
    key: K,
    value: RegisterFormValues[K]
  ) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit(values)
      }}
    >
      <FormField
        id="register-email"
        label="Correo electrónico"
        required
        error={fieldErrors?.email}
      >
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          required
          value={values.email}
          onChange={(event) => updateField("email", event.target.value)}
        />
      </FormField>

      <FormField
        id="register-birth-date"
        label="Fecha de nacimiento"
        required
        error={fieldErrors?.birthDate}
      >
        <Input
          id="register-birth-date"
          type="date"
          required
          value={values.birthDate}
          onChange={(event) => updateField("birthDate", event.target.value)}
        />
      </FormField>

      <FormField
        id="register-phone"
        label="Número celular"
        required
        error={fieldErrors?.phone}
      >
        <Input
          id="register-phone"
          type="tel"
          autoComplete="tel"
          required
          value={values.phone}
          onChange={(event) => updateField("phone", event.target.value)}
        />
      </FormField>

      <FormField
        id="register-password"
        label="Contraseña"
        required
        error={fieldErrors?.password}
      >
        <Input
          id="register-password"
          type="password"
          autoComplete="new-password"
          required
          value={values.password}
          onChange={(event) => updateField("password", event.target.value)}
        />
      </FormField>

      {error && (
        <p className="text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" disabled={loading} className="mt-2 w-full">
        {loading ? "Creando cuenta..." : "Registrarse"}
      </Button>
    </form>
  )
}

export { RegisterForm }
export type { RegisterFormValues }
