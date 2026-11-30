import { Elysia } from "elysia";
import { CloudflareAdapter } from "elysia/adapter/cloudflare-worker";
import packages from "./fdroid/packages.json";
import { createHeaders, mkHeaders } from "./lib";

export default new Elysia({
  adapter: CloudflareAdapter,
})
  .use((app) => {
    for (const { name, url, headers } of packages) {
      app.get(`/repo/${name}`, async () => {
        const res = await fetch(url, {
          headers: createHeaders(url, headers),
          redirect: "follow",
          encodeResponseBody: "manual",
        });
        return new Response(res.body, {
          headers: mkHeaders({
            "content-type": "application/vnd.android.package-archive",
            "content-length": res.headers.get("content-length"),
            "cache-control": "public, max-age=86400",
          }),
        });
      });
    }
    return app;
  })
  .compile();
