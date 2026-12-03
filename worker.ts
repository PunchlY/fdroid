import { Elysia } from "elysia";
import { CloudflareAdapter } from "elysia/adapter/cloudflare-worker";
import packages from "./fdroid/packages.json";
import { createHeaders } from "./lib";

export default new Elysia({
  adapter: CloudflareAdapter,
})
  .use((app) =>
    app.get("/", function* ({ set }) {
      set.headers["cache-control"] = "public, max-age=86400";
      for (const { method, path } of app.routes) {
        yield `${method} ${path}\n`;
      }
    }),
  )
  .use((app) => {
    for (const [name, { url, headers }] of Object.entries(packages)) {
      app.get(`/repo/${name}`, async ({ set }) => {
        const res = await fetch(url, {
          headers: createHeaders(url, headers),
          redirect: "follow",
          encodeResponseBody: "manual",
        });
        set.headers["cache-control"] =
          res.status >= 500
            ? "public, max-age=60"
            : res.status >= 400
              ? "no-store"
              : "public, max-age=86400";
        return res;
      });
    }
    return app;
  })
  .compile();
