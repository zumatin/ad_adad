import * as React from "react"

import { cn } from "@/lib/utils"

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        // ✅ More "premium" and visibly different:
        // - stronger shadow
        // - subtle ring for crisp edge
        // - slightly more blur and highlight
        "relative overflow-hidden bg-card/78 text-card-foreground flex flex-col gap-6 rounded-3xl border border-border/70 py-6",
        "shadow-[0_18px_55px_-28px_rgba(0,0,0,0.38)] hover:shadow-[0_28px_85px_-45px_rgba(0,0,0,0.48)] transition-shadow duration-200",
        "ring-1 ring-black/5 dark:ring-white/10",
        "supports-[backdrop-filter]:bg-card/62 backdrop-blur-xl",
        // subtle highlight layer (depth)
        "before:pointer-events-none before:absolute before:inset-0 before:bg-gradient-to-br before:from-white/60 before:via-white/10 before:to-transparent",
        "dark:before:from-white/14 dark:before:via-white/0 dark:before:to-transparent",
        // subtle inner vignette (adds contrast without looking noisy)
        "after:pointer-events-none after:absolute after:inset-0 after:shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] dark:after:shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-2 px-6 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-6",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn("leading-none font-semibold tracking-tight", className)}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-6", className)}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center px-6 [.border-t]:pt-6", className)}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
