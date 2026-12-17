import { createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@drilling/ui/styles/globals.css"
import "@fontsource-variable/geist"
import "./app/shell.css"
import { modules } from "./app/commands"
import { Shell } from "./app/shell"

const route = createRootRoute({
  validateSearch: (search: Record<string, unknown>) => ({
    module: modules.find((name) => name === search.module) ?? "Home",
  }),
  component: Application,
})
function Application() {
  const { module } = route.useSearch()
  const navigate = route.useNavigate()
  return <Shell active={module} select={(module) => navigate({ search: { module } })} canPrint />
}
const router = createRouter({ routeTree: route })
const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element")
createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
