import { app } from "./app"

app.listen(
  {
    hostname: Bun.env.API_HOST ?? "127.0.0.1",
    port: Number(Bun.env.PORT ?? 3000),
  },
  (server) => {
    console.log(`API listening on ${server.url}`)
  },
)
