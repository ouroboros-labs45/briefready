import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5.5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-border bg-secondary text-secondary-foreground",
        destructive:
          "border-red-200 bg-red-50 text-red-700",
        outline: "border-border bg-card text-foreground",
        ghost: "border-transparent text-muted-foreground hover:bg-muted",
        signal: "border-blue-200 bg-blue-50 text-blue-700",
        verified: "border-emerald-200 bg-emerald-50 text-emerald-700",
        warning: "border-red-200 bg-red-50 text-red-700",
        pending: "border-amber-200 bg-amber-50 text-amber-800",
        decision: "border-indigo-200 bg-indigo-50 text-indigo-700",
        darkMuted: "border-zinc-700 bg-zinc-800/80 text-zinc-300",
        darkWarn: "border-red-500/30 bg-red-500/15 text-red-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
