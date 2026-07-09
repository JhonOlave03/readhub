import type { ReactNode } from "react"
import Link from "next/link"

import { Container } from "@/components/layout/Container"

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/40 px-4 py-8 sm:py-12">
      <div className="mb-6 flex flex-col items-center gap-1.5 sm:mb-8">
        <Link
          href="/login"
          className="flex items-center gap-2 text-xl font-bold tracking-tight text-foreground"
        >
          <span className="flex size-9 items-center justify-center rounded-md bg-primary text-base text-primary-foreground">
            R
          </span>
          ReadHub
        </Link>
        <p className="text-sm text-muted-foreground">
          Publica y descubre artículos.
        </p>
      </div>

      <Container variant="content" className="max-w-sm">
        <div className="rounded-xl border border-border bg-card p-6 shadow-card sm:p-8">
          {children}
        </div>
      </Container>
    </div>
  )
}
