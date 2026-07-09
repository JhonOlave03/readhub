"use client"

import type { ReactNode } from "react"
import { useRouter } from "next/navigation"

import { useAuth } from "@/hooks/useAuth"
import { Navbar } from "@/components/navigation/Navbar"
import { Spinner } from "@/components/ui/spinner"

function getDisplayName(email: string) {
  return email.split("@")[0] || email
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, initializing, logout } = useAuth()
  const router = useRouter()

  async function handleLogout() {
    try {
      await logout()
    } catch {
      return
    }
    router.push("/login")
    router.refresh()
  }

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner className="size-6" />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar
        user={
          user ? { name: getDisplayName(user.email), email: user.email } : null
        }
        onLogout={handleLogout}
      />
      <main className="flex-1">{children}</main>
    </div>
  )
}
