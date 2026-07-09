"use client"

import { Heart } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

interface LikeButtonProps {
  liked: boolean
  count: number
  onToggle?: () => void
  disabled?: boolean
  className?: string
}

function LikeButton({
  liked,
  count,
  onToggle,
  disabled,
  className,
}: LikeButtonProps) {
  return (
    <Button
      type="button"
      variant={liked ? "secondary" : "outline"}
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={liked}
      className={cn("gap-1.5", className)}
    >
      <Heart className={cn("size-4", liked && "fill-current text-destructive")} />
      {count}
    </Button>
  )
}

export { LikeButton }
