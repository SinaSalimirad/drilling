import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@drilling/ui/styles/globals.css"

const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element")

createRoot(root).render(
  <StrictMode>
    <main className="grid min-h-screen place-items-center">
      <h1 className="text-2xl font-bold">Daily Drilling &amp; Mud Report</h1>
    </main>
  </StrictMode>,
)
