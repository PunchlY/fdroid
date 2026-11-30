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
          encodeResponseBody: "manual",
        });
        if (res.ok) {
          set.headers["content-type"] =
            "application/vnd.android.package-archive";
          set.headers["cache-control"] = "public, max-age=86400";
        }
        return res;
      });
    }
    return app;
  })
  .compile();
