"use client"

import * as React from "react"
import { Upload, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

interface FileInputProps
  extends Omit<React.ComponentProps<"input">, "type" | "value" | "onChange"> {
  fileName?: string | null
  onFileChange?: (file: File | null) => void
  placeholder?: string
}

function FileInput({
  className,
  id,
  accept,
  fileName,
  onFileChange,
  placeholder = "Seleccionar archivo",
  disabled,
  ...props
}: FileInputProps) {
  const inputRef = React.useRef<HTMLInputElement>(null)

  return (
    <div
      data-slot="file-input"
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null
          onFileChange?.(file)
        }}
        {...props}
      />
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="size-4" />
        {fileName ? "Cambiar archivo" : placeholder}
      </Button>
      {fileName && (
        <span className="flex max-w-60 items-center gap-1 truncate text-sm text-muted-foreground">
          <span className="truncate">{fileName}</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              if (inputRef.current) inputRef.current.value = ""
              onFileChange?.(null)
            }}
            className="shrink-0 rounded-full p-0.5 text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X className="size-3.5" />
            <span className="sr-only">Quitar archivo</span>
          </button>
        </span>
      )}
    </div>
  )
}

export { FileInput }
