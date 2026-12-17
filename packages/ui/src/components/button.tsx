import { Button as BaseButton } from "@base-ui/react/button"
import { cn } from "../lib/utils"

export function Button({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <BaseButton
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-md p-1.5 font-medium hover:bg-muted aria-pressed:bg-accent aria-pressed:text-primary disabled:opacity-45 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  )
}
