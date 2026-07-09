"use client"

import * as React from "react"

import {
  authService,
  type AuthUser,
  type LoginInput,
  type RegisterInput,
} from "@readhub/services/auth.service"
import { getErrorMessage } from "@/lib/utils"

// Supabase Auth devuelve sus mensajes de error en inglés; se traducen los
// casos más comunes para cumplir los mensajes en español exigidos por la
// especificación (ej. "El correo electrónico ya se encuentra registrado.").
function translateAuthError(message: string): string {
  const normalized = message.toLowerCase()

  if (normalized.includes("already registered") || normalized.includes("already exists")) {
    return "El correo electrónico ya se encuentra registrado."
  }
  if (normalized.includes("invalid login credentials")) {
    return "Correo electrónico o contraseña incorrectos."
  }
  if (normalized.includes("password") && normalized.includes("least")) {
    return "La contraseña no cumple con los requisitos mínimos."
  }
  if (normalized.includes("invalid email") || normalized.includes("unable to validate email")) {
    return "El correo electrónico no es válido."
  }
  if (normalized.includes("email not confirmed")) {
    return "Debes confirmar tu correo electrónico antes de iniciar sesión."
  }

  return message
}

function useAuth() {
  const [user, setUser] = React.useState<AuthUser | null>(null)
  const [initializing, setInitializing] = React.useState(true)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const refresh = React.useCallback(async () => {
    const current = await authService.getCurrentUser()
    setUser(current)
    return current
  }, [])

  React.useEffect(() => {
    let active = true
    refresh().finally(() => {
      if (active) setInitializing(false)
    })
    return () => {
      active = false
    }
  }, [refresh])

  const register = React.useCallback(
    async (input: RegisterInput) => {
      setLoading(true)
      setError(null)
      try {
        const result = await authService.register(input)
        // Si el proyecto de Supabase exige confirmación de correo, `signUp`
        // no deja sesión activa (result.session es null) hasta que el
        // usuario confirme desde su email. En ese caso no hay nada que
        // refrescar todavía: la pantalla debe avisar en vez de redirigir.
        if (!result.session) {
          return { user: null, needsEmailConfirmation: true }
        }
        const user = await refresh()
        return { user, needsEmailConfirmation: false }
      } catch (err) {
        setError(translateAuthError(getErrorMessage(err)))
        throw err
      } finally {
        setLoading(false)
      }
    },
    [refresh]
  )

  const login = React.useCallback(
    async (input: LoginInput) => {
      setLoading(true)
      setError(null)
      try {
        await authService.login(input)
        return await refresh()
      } catch (err) {
        setError(translateAuthError(getErrorMessage(err)))
        throw err
      } finally {
        setLoading(false)
      }
    },
    [refresh]
  )

  const logout = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      await authService.logout()
      setUser(null)
    } catch (err) {
      setError(getErrorMessage(err))
      throw err
    } finally {
      setLoading(false)
    }
  }, [])

  return {
    user,
    isAuthenticated: user !== null,
    initializing,
    loading,
    error,
    register,
    login,
    logout,
    refresh,
  }
}

export { useAuth }
