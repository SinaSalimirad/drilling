import type { App } from "@drilling/api"
import { treaty } from "@elysiajs/eden"

const origin =
  import.meta.env.VITE_API_ORIGIN ||
  (import.meta.env.DEV ? "http://127.0.0.1:3000" : window.location.origin)

export const api = treaty<App>(origin, {
  parseDate: false,
  onRequest(_path, init) {
    // Eden adds a JSON Content-Type to bodyless queries, triggering an unnecessary preflight.
    const headers = init.headers
    if (init.method === "GET" && headers && "content-type" in headers) {
      delete headers["content-type"]
    }
  },
}).api.v1
