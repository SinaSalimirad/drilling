import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@drilling/ui/styles/globals.css"
import "@fontsource-variable/geist"
import "./app/shell.css"
import { router } from "./app/router"

const queryClient = new QueryClient()
const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element")
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
