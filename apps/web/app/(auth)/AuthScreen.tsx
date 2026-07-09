"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { useAuth } from "@/hooks/useAuth"
import { LoginForm, type LoginFormValues } from "@/components/forms/LoginForm"
import {
  RegisterForm,
  type RegisterFormValues,
} from "@/components/forms/RegisterForm"

type AuthMode = "login" | "register"

interface AuthScreenProps {
  mode: AuthMode
}

function AuthScreen({ mode: initialMode }: AuthScreenProps) {
  const [mode, setMode] = React.useState<AuthMode>(initialMode)
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  )
  const { login, register, loading, error } = useAuth()
  const router = useRouter()

  React.useEffect(() => {
    setMode(initialMode)
  }, [initialMode])

  function switchMode(nextMode: AuthMode) {
    setSuccessMessage(null)
    setMode(nextMode)
    router.replace(nextMode === "login" ? "/login" : "/register", {
      scroll: false,
    })
  }

  async function handleLogin(values: LoginFormValues) {
    setSuccessMessage(null)
    try {
      await login(values)
    } catch {
      return
    }
    router.push("/")
    router.refresh()
  }

  async function handleRegister(values: RegisterFormValues) {
    setSuccessMessage(null)
    let result: Awaited<ReturnType<typeof register>>
    try {
      result = await register(values)
    } catch {
      return
    }

    if (result.needsEmailConfirmation) {
      setSuccessMessage(
        "Registro exitoso. Revisa tu correo electrónico para confirmar tu cuenta antes de iniciar sesión."
      )
      setTimeout(() => switchMode("login"), 1500)
      return
    }

    setSuccessMessage("Registro exitoso. Redirigiendo...")
    setTimeout(() => {
      router.push("/")
      router.refresh()
    }, 900)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {mode === "login" ? "Inicia sesión" : "Crea tu cuenta"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {mode === "login"
            ? "Ingresa tus credenciales para continuar."
            : "Completa tus datos para unirte a ReadHub."}
        </p>
      </div>

      {successMessage && (
        <p
          role="status"
          className="rounded-md border border-accent/30 bg-accent/10 px-3 py-2 text-sm font-medium text-accent"
        >
          {successMessage}
        </p>
      )}

      {mode === "login" ? (
        <LoginForm onSubmit={handleLogin} loading={loading} error={error} />
      ) : (
        <RegisterForm
          onSubmit={handleRegister}
          loading={loading}
          error={error}
        />
      )}

      <p className="text-center text-sm text-muted-foreground">
        {mode === "login" ? (
          <>
            ¿No tienes cuenta?{" "}
            <button
              type="button"
              onClick={() => switchMode("register")}
              className="font-medium text-accent outline-none hover:underline focus-visible:underline"
            >
              Regístrate
            </button>
          </>
        ) : (
          <>
            ¿Ya tienes cuenta?{" "}
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="font-medium text-accent outline-none hover:underline focus-visible:underline"
            >
              Inicia sesión
            </button>
          </>
        )}
      </p>
    </div>
  )
}

export { AuthScreen }
