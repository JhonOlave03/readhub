import Link from "next/link"
import { PenSquare } from "lucide-react"

import { Container } from "@/components/layout/Container"
import { Button } from "@/components/ui/button"
import { NavLink } from "@/components/navigation/NavLink"
import { UserMenu, type UserMenuUser } from "@/components/navigation/UserMenu"
import { MobileNav } from "@/components/navigation/MobileNav"

interface NavbarProps {
  user?: UserMenuUser | null
  onLogout?: () => void
}

function Navbar({ user, onLogout }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <Container variant="shell">
        <div className="flex h-14 items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2 text-lg font-bold tracking-tight text-foreground"
            >
              <span className="flex size-7 items-center justify-center rounded-md bg-primary text-sm text-primary-foreground">
                R
              </span>
              ReadHub
            </Link>
            <nav className="hidden items-center gap-1 md:flex">
              <NavLink href="/">Inicio</NavLink>
              <NavLink href="/chat">Asistente</NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild size="sm" className="hidden gap-1.5 md:inline-flex">
              <Link href="/upload">
                <PenSquare className="size-4" />
                Cargar artículo
              </Link>
            </Button>
            {user && (
              <div className="hidden md:block">
                <UserMenu user={user} onLogout={onLogout} />
              </div>
            )}
            <MobileNav user={user} onLogout={onLogout} />
          </div>
        </div>
      </Container>
    </header>
  )
}

export { Navbar }
