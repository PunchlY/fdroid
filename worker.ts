import { Elysia } from "elysia";
import { CloudflareAdapter } from "elysia/adapter/cloudflare-worker";
import packages from "./fdroid/packages.json";
import { createHeaders } from "./lib";

export default new Elysia({
  adapter: CloudflareAdapter,
})
  .use((app) => {
    for (const { name, url, headers } of packages) {
      app.get(`/repo/${name}`, async ({ set }) => {
        const res = await fetch(url, {
          headers: createHeaders(url, headers),
          redirect: "follow",
        });
        set.headers["content-type"] = "application/vnd.android.package-archive";
        set.headers["cache-control"] = "public, max-age=14400";
        return res.body;
      });
    }
    return app;
  })
  .compile();
