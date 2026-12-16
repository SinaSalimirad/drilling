import { app } from "./app"
import { env } from "./config/env.config"

app.listen(
  {
    hostname: env.API_HOST,
    port: env.PORT,
  },
  (server) => {
    console.log(`API listening on ${server.url}`)
  },
)
