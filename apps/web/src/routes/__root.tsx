import { createRootRoute } from "@tanstack/react-router"
import { modules } from "../app/commands"
import { Shell } from "../app/shell"

export const Route = createRootRoute({
  validateSearch: (search: Record<string, unknown>) => ({
    module: modules.find((name) => name === search.module) ?? "Home",
  }),
  component: Application,
})

function Application() {
  const { module } = Route.useSearch()
  const navigate = Route.useNavigate()
  return <Shell active={module} select={(module) => navigate({ search: { module } })} canPrint />
}
