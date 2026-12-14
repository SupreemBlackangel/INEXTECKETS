import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createLocalApp } from "./local.js";
import { maxTicketFileBytes, ticketFileUploadPath } from "./ticket-files.js";
const hosted = process.argv.includes("--render");
const port = Number(process.env.PORT || 3080),
  address = new URL(
    hosted ? process.env.RENDER_EXTERNAL_URL : `http://localhost:${port}`,
  ),
  origin = address.origin,
  files = {
    "/": "index.html",
    "/app.js": "app.js",
    "/styles.css": "styles.css",
    "/inex-logo.png": "inex-logo.png",
  },
  types = {
    html: "text/html; charset=utf-8",
    js: "text/javascript; charset=utf-8",
    css: "text/css; charset=utf-8",
    png: "image/png",
  };
if (
  hosted &&
  (address.protocol !== "https:" ||
    !address.hostname.endsWith(".onrender.com") ||
    address.username ||
    address.password ||
    address.pathname !== "/" ||
    address.search ||
    address.hash)
)
  throw new Error(
    "RENDER_EXTERNAL_URL must be the HTTPS Render service origin.",
  );
const assets = async (req) => {
  const f = files[new URL(req.url).pathname];
  if (!f) return new Response("Not found", { status: 404 });
  try {
    return new Response(
      await readFile(new URL("../public/" + f, import.meta.url)),
      { headers: { "content-type": types[f.split(".").at(-1)] } },
    );
  } catch {
    return new Response("Not found", { status: 404 });
  }
};
const app = hosted
  ? await (
      await import("./postgres.js")
    ).createPostgresApp({
      connectionString: process.env.DATABASE_URL,
      origin,
      assets,
      bootstrap: {
        email: process.env.INEX_ADMIN_EMAIL,
        name: process.env.INEX_ADMIN_NAME,
        password: process.env.INEX_ADMIN_PASSWORD,
      },
    })
  : await createLocalApp({
      database: resolve(process.env.DATABASE_PATH || "data/support.sqlite"),
      origin,
      assets,
    });
const server = http.createServer(async (req, res) => {
  try {
    if (hosted && req.method === "GET" && req.url === "/healthz") {
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      res.end("OK");
      return;
    }
    if (
      req.headers.host !== address.host ||
      !req.url?.startsWith("/") ||
      /^\/[\\/]/.test(req.url)
    ) {
      res.writeHead(403);
      res.end("Forbidden host");
      return;
    }
    const bodyLimit =
      req.method === "POST" && ticketFileUploadPath.test(req.url.split("?")[0])
        ? maxTicketFileBytes
        : 24000;
    let size = 0,
      chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size > bodyLimit) {
        res.writeHead(413);
        res.end("Request too large");
        return;
      }
      chunks.push(c);
    }
    const response = await app.fetch(
      new Request(origin + req.url, {
        method: req.method,
        headers: req.headers,
        body: ["GET", "HEAD"].includes(req.method)
          ? undefined
          : Buffer.concat(chunks),
      }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500);
    res.end("Server error");
  }
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(port, hosted ? "0.0.0.0" : "127.0.0.1", () =>
  console.log(
    hosted
      ? `Support desk: ${origin}`
      : `Support desk: ${origin} (local SQLite; loopback only)`,
  ),
);
for (const event of ["SIGTERM", "SIGINT"])
  process.on(event, () =>
    server.close(async () => {
      await app.close();
      process.exit(0);
    }),
  );
