import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

interface ContainerProps {
  children: ReactNode
  variant?: "shell" | "content"
  className?: string
}

const variantClasses: Record<NonNullable<ContainerProps["variant"]>, string> = {
  shell: "max-w-shell",
  content: "max-w-content",
}

function Container({ children, variant = "shell", className }: ContainerProps) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 sm:px-6 lg:px-8",
        variantClasses[variant],
        className
      )}
    >
      {children}
    </div>
  )
}

export { Container }
