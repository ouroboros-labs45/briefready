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
        destructive: "border-[#F1C5BC] bg-[#FDF0ED] text-[#A82716]",
        outline: "border-border bg-card text-foreground",
        ghost: "border-transparent text-muted-foreground hover:bg-muted",
        signal: "border-[#F0C7BC] bg-[#F9EBE6] text-[#A8301B]",
        verified: "border-[#B3DFCE] bg-[#E9F5F0] text-[#166549]",
        warning: "border-[#F1C5BC] bg-[#FDF0ED] text-[#A82716]",
        pending: "border-[#F0D4A3] bg-[#FEF6E7] text-[#9A4A0A]",
        decision: "border-[#D4CEC3] bg-[#EFECE6] text-[#3F3A34]",
        darkMuted: "border-white/15 bg-white/8 text-[#D8D1C6]",
        darkWarn: "border-[#E06D53]/40 bg-[#C83E25]/20 text-[#F8B4A3]",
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
