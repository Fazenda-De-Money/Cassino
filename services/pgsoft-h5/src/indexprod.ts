import express, { Request, Response } from "express"
import helmet from "helmet"
import cors from "cors"
import fs from "fs"
import https from "https"
import http from "http"
import logger from "./logger/index"
import routes from "./routes"
import * as figlet from "figlet"
import path from "path"
import { Server, Socket } from "socket.io"
import allfunctions from "./functions/allfunctions"
import { emitirEventoInterno, adicionarListener } from "./serverEvents"

import "dotenv/config"

// const privateKey = fs.readFileSync("server.key", "utf8")
// const certificate = fs.readFileSync("server.crt", "utf8")
// const credentials = {
//   key: privateKey,
//   cert: certificate,
// }
const app = express()
// Log de requests: o shell H5 não loga nada e, sem isto, não há visibilidade
// do que a página busca (diagnóstico do splash parado no CAIS).
app.use((req: Request, res: Response, next) => {
   res.on("finish", () => console.log("REQ", res.statusCode, req.method, req.originalUrl.slice(0, 110)))
   next()
})
// O shell registra o service worker de /shared/service-worker/ com scope "/":
// sem o header, o navegador rejeita o registro e o boot do jogo (register().
// then(buscar config)) para no splash.
app.use((req: Request, res: Response, next) => {
   if (req.originalUrl.startsWith("/shared/service-worker/")) res.setHeader("Service-Worker-Allowed", "/")
   next()
})
const httpServer = http.createServer(app)
// Grazas de ping maiores: pelo proxy do CAIS o socket.io caía a cada ~15-20 s
// ("ping timeout" + reconexão no log); 60 s de tolerância segura o keep-alive.
const io = new Server(httpServer, { pingInterval: 25000, pingTimeout: 60000 })

console.log(figlet.textSync("API DE JOGOS JOHN"), "\n")

// httpServer.listen(process.env.PORT, () => {
//   logger.info("SERVIDOR INICIADO JOHN " + process.env.PORT)

// })
declare module "express-serve-static-core" {
   interface Request {
      io: Server
   }
}
const users = new Map<string, any>()

io.on("connection", async (socket: Socket) => {
   console.log("Usuário Conectado")

   socket.on("join", async (socket1) => {
      const token: any = socket1.token
      const gameid: any = socket1.gameId

      setInterval(async function () {
         const user = await allfunctions.getuserbytoken(token)

         if (!user[0]) {
            socket.disconnect(true)
            return false
         }

         const retornado = user[0].valorganho
         const valorapostado = user[0].valorapostado

         const rtp = Math.round((retornado / valorapostado) * 100)

         if (isNaN(rtp) === false) {
            await allfunctions.updatertp(token, rtp)
         }
      }, 10000)
   })

   adicionarListener("attganho", async (dados) => {
      users.forEach(async (valor, chave) => {
         let newvalue = parseFloat(users.get(socket.id).aw) + dados.aw
         users.set(socket.id, {
            aw: newvalue,
         })
      })
      emitirEventoInterno("awreceive", {
         aw: users.get(socket.id).aw,
      })
   })

   adicionarListener("att", (dados) => {
      users.forEach((valor, chave) => {
         if (valor.token === dados.token) {
            return false
         } else {
            users.set(socket.id, {
               token: dados.token,
               username: dados.username,
               bet: dados.bet,
               saldo: dados.saldo,
               rtp: dados.rtp,
               agentid: dados.agentid,
               socketid: socket.id,
               gamecode: dados.gamecode,
               aw: 0,
            })
         }
      })

      if (Object.keys(users).length === 0) {
         users.set(socket.id, {
            token: dados.token,
            username: dados.username,
            bet: dados.bet,
            saldo: dados.saldo,
            rtp: dados.rtp,
            agentid: dados.agentid,
            socketid: socket.id,
            gamecode: dados.gamecode,
            aw: 0,
         })
      }
   })

   socket.on("disconnect", (reason) => {
      users.delete(socket.id)

      console.log("Cliente desconectado:", reason)
   })
})

// Middleware para adicionar o socket.io em cada requisição
app.use((req: Request, res: Response, next) => {
   req.io = io // Adiciona o socket.io ao objeto req
   next()
})

app.use(cors())
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// O loop do H5 roda a 60 fps sem teto e, em navegador sem GPU, prende a thread
// principal — a aba trava e nem o DevTools abre. Telar em ~30 fps injetando um
// script no <head> do index.html devolve folga sem mexer no bundle minificado.
const RAF_THROTTLE_SNIPPET =
   "<script>(function(){var orig=window.requestAnimationFrame.bind(window);" +
   "var last=0;var min=80;window.requestAnimationFrame=function(cb){" +
   "return orig(function step(t){if(t-last<min)return orig(step);last=t;cb(t);});};" +
   "})();</script>"
app.use((req: Request, res: Response, next) => {
   const isIndex = req.path === "/" || req.path.endsWith("index.html")
   if (!isIndex) return next()
   const file = path.join(__dirname, "public", req.path === "/" ? "index.html" : req.path)
   fs.readFile(file, "utf8", (err, html) => {
      if (err) return next()
      res.type("html").send(html.replace("<head>", "<head>" + RAF_THROTTLE_SNIPPET))
   })
})

// O shell H5 pede o diretório do bundle (`/<jogo>/assets/resources`) como se
// fosse um arquivo; sem isto o express.static responde 404 e o loader trava em
// retry. Servimos o config.*.json do bundle nesse caminho.
app.use((req: Request, res: Response, next) => {
   const m = /^\/(\d+)\/assets\/(resources|main)\/?$/.exec(req.path)
   if (!m) return next()
   const dir = path.join(__dirname, "public", m[1], "assets", m[2])
   const cfg = fs.readdirSync(dir).find((f) => /^config\..*\.json$/.test(f))
   if (!cfg) return next()
   res.type("json").send(fs.readFileSync(path.join(dir, cfg), "utf8"))
})

app.use("/", express.static(path.join(__dirname, "public")))
// Callbacks do agente (mesmas rotas da entrada de dev, `src/index.ts`): o
// `callbackgame` e os controllers de spin chamam o próprio serviço por
// `callbackurl` — sem elas, a entrada de produção responde 404.
app.post("/gold_api/user_balance", (req: Request, res: Response) => {
   res.send({ msg: "OK", user_code: req.body?.user_code })
})

app.post("/gold_api/game_callback", (req: Request, res: Response) => {
   res.send({ status: 1 })
})
app.use(
   helmet.contentSecurityPolicy({
      useDefaults: false,
      directives: {
         "default-src": ["'none'"],
         "base-uri": "'self'",
         "font-src": ["'self'", "https:", "data:"],
         "frame-ancestors": ["'self'"],
         "img-src": ["'self'", "data:"],
         "object-src": ["'none'"],
         "script-src": ["'self'", "https://cdnjs.cloudflare.com"],
         "script-src-attr": "'none'",
         "style-src": ["'self'", "https://cdnjs.cloudflare.com"],
      },
   }),
)

app.use("/status", (req, res) => {
   res.json({ status: "operational" })
})
app.use(routes)
httpServer.listen(process.env.PORT, () => {
   logger.info("SERVIDOR INICIADO API JOHN " + process.env.PORT)
})
