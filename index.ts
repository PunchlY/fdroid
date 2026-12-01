#!/usr/bin/env bun
import Type from "typebox";
import { StaticDecode } from "typebox";
import Value from "typebox/value";
import Schema, { Meta } from "typebox/schema";
import { Octokit } from "octokit";
import { downloadFile, downloadSequence } from "ipull";
import { basename } from "node:path";
import { link, rm } from "node:fs/promises";
import { parseArgs } from "node:util";
import { createHeaders } from "./lib";

const Schemas = Type.Module({
  regexp: Type.Decode(
    Type.String({ pattern: "^/.+/[dgimsuvy]*$" }),
    (value) => {
      const match = value.match(/^\/(.+)\/([dgimsuvy]*)$/s)!;
      return new RegExp(match[1], match[2]);
    },
  ),
  _filter: Type.Union([
    Type.InstanceType(RegExp),
    Type.Ref("regexp"),
    Type.String({ pattern: "^[^/]" }),
  ]),
  filter: Type.Union([Type.Ref("_filter"), Type.Array(Type.Ref("_filter"))]),

  meta: Type.Partial(
    Type.Object({
      author: Type.String(),
      email: Type.String({ format: "uri" }),
      license: Type.String(),
      website: Type.String({ format: "uri" }),
      source: Type.String({ format: "uri" }),
      issue: Type.String({ format: "uri" }),
      changelogUrl: Type.String({ format: "uri" }),
      changelog: Type.String(),
      summary: Type.String(),
      categories: Type.Array(Type.String()),
    }),
  ),

  github: Type.Interface([Type.Ref("meta")], {
    type: Type.Literal("github"),
    owner: Type.String(),
    repo: Type.String(),
    tag: Type.Optional(Type.String()),
    preRelease: Type.Boolean({ default: false }),
    filter: Type.Optional(Type.Ref("filter")),
  }),

  http: Type.Interface([Type.Ref("meta")], {
    type: Type.Literal("http"),
    url: Type.String({ format: "uri" }),
    ids: Type.Array(Type.String(), { default: [] }),
    headers: Type.Optional(Type.Record(Type.String(), Type.String())),
  }),

  config: Type.Union([Type.Ref("github"), Type.Ref("http")]),
});

namespace Pattern {
  export const github = new URLPattern("github::owner/:repo");
}

const values = Schema.Parse(
  Type.Object({
    config: Type.String(),
    clean: Type.Boolean(),
  }),
  parseArgs({
    args: process.argv.slice(2),
    options: {
      config: { type: "string" },
      clean: { type: "boolean", default: true },
    },
    allowNegative: true,
  }).values,
);

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN,
});

async function mkMetadata(metadata: StaticDecode<typeof Schemas.meta>) {
  const github = Pattern.github.exec(metadata.source)?.pathname.groups as
    | {
        owner: string;
        repo: string;
      }
    | undefined;
  if (github) {
    const { data: repoData } = await octokit.rest.repos.get(github);
    const { data: ownerData } = await octokit.rest.users.getById({
      account_id: repoData.owner.id,
    });
    return {
      author: ownerData.name || ownerData.login,
      email: ownerData.email || undefined,
      license: repoData.license?.spdx_id || undefined,
      website: repoData.homepage
        ? URL.parse(repoData.homepage)?.href
        : undefined,
      issue: repoData.has_issues ? `${repoData.html_url}/issues` : undefined,
      changelogUrl: `${repoData.html_url}/releases`,
      summary: repoData.description || undefined,
      ...metadata,
      source: repoData.html_url,
    };
  }
  return metadata;
}

function subst(input: string, args: Record<string, string>) {
  const names = Object.keys(args)
    .map((key) => RegExp.escape(key))
    .join("|");
  return input.replace(
    new RegExp(`\\$(${names})|\\$\{(${names})}`),
    (sub, name0, name = name0) =>
      Object.hasOwn(args, name) ? args[name] : sub,
  );
}

function callFilter(
  filter: StaticDecode<typeof Schemas.filter>,
  name: string,
  args: Record<string, string>,
) {
  filter = Array.isArray(filter) ? filter : [filter];
  return filter.some((call) =>
    call instanceof RegExp ? call.test(name) : subst(call, args) === name,
  );
}

async function* parseConfigs() {
  for await (const path of new Bun.Glob("**/*.{json,toml,yaml,js,ts}").scan({
    cwd: values.config,
    absolute: true,
  })) {
    const config = Value.Decode(Schemas.config, await import(path));
    switch (config.type) {
      case "github": {
        const { owner, repo, tag, preRelease, filter } = config;
        const { data } = tag
          ? await octokit.rest.repos.getReleaseByTag({
              owner,
              repo,
              tag,
            })
          : preRelease
            ? await octokit.rest.repos.listReleases({
                owner,
                repo,
              })
            : await octokit.rest.repos.getLatestRelease({
                owner,
                repo,
              });
        const release = Array.isArray(data)
          ? data.find(({ draft }) => !draft)
          : data;

        if (!release) {
          return;
        }

        const metadata = await mkMetadata({
          source: `github:${owner}/${repo}`,
          changelog: release.body || undefined,
          ...config,
        });

        for (const asset of release.assets) {
          if (
            asset.content_type !== "application/vnd.android.package-archive"
          ) {
            continue;
          }
          if (
            filter !== undefined &&
            !callFilter(filter, asset.name, {
              tag_name: release.tag_name,
            })
          ) {
            continue;
          }
          yield {
            ...metadata,
            url: asset.url,
            headers: { accept: "application/octet-stream" },
            fileName: [
              "gh",
              owner,
              repo,
              release.tag_name,
              asset.id,
              asset.name,
            ].join("_"),
          };
        }
        break;
      }
      case "http":
        const { url, ids = [], headers } = config;
        const fileName = basename(
          Bun.fileURLToPath(new URL(new URL(url).pathname, "file:")),
        );
        yield {
          ...(await mkMetadata(config)),
          url,
          headers,
          fileName: [
            "http",
            Bun.randomUUIDv5(url, "url").replaceAll("-", ""),
            ...ids,
            fileName,
          ].join("_"),
        };
        break;
    }
  }
}

const configs = await Array.fromAsync(
  (async function* () {
    for await (const { url, headers, fileName, ...meta } of parseConfigs()) {
      const file = await downloadFile({
        url,
        headers: createHeaders(url, headers),
        fileName,
        directory: ".cache",
        skipExisting: true,
      });
      yield { file, url, headers, meta };
    }
  })(),
);

await (
  await downloadSequence(
    {
      cliProgress: true,
    },
    ...configs.map(({ file }) => file),
  )
).download();

const packages = new Set<{
  name: string;
  url: string;
  headers?: Record<string, string>;
}>();

for (const { file, url, headers, meta } of configs) {
  const [info]: [
    {
      package: string;
      VersionCode: number;
      VersionName: string;
      AppName: string;
      AppIcon: string;
    },
  ] =
    await Bun.$`APKEditor info -t json -i ${file.fileAbsolutePath} -package -app-name -app-icon -version-code -version-name`.json();

  const hasher = new Bun.CryptoHasher("sha256");
  for await (const chunk of Bun.file(file.fileAbsolutePath).stream()) {
    hasher.update(chunk);
  }
  const hash = hasher.digest("hex").slice(0, 8);
  const name = `${info.package}.${info.VersionCode}.${hash}.apk`;

  await link(file.fileAbsolutePath, `./fdroid/repo/${name}`);

  packages.add({
    name,
    url,
    headers,
  });

  await Bun.file(`fdroid/metadata/${info.package}.yml`).write(
    Bun.YAML.stringify(
      {
        Name: info.AppName,
        AuthorName: meta.author,
        AuthorEmail: meta.email,
        License: meta.license,
        WebSite: meta.website,
        SourceCode: meta.source,
        IssueTracker: meta.issue,
        Changelog: meta.changelogUrl,
        Summary: meta.summary,
        Categories: meta.categories,
      },
      null,
      2,
    ),
  );
  if (meta.changelog) {
    await Bun.file(
      `fdroid/metadata/${info.package}/en-US/changelogs/${info.VersionCode}.txt`,
    ).write(meta.changelog);
  }
}

await Bun.write("fdroid/packages.json", JSON.stringify(Array.from(packages)));

await Bun.$`fdroid update --use-date-from-apk --delete-unknown --pretty`.cwd(
  "fdroid",
);

if (!values.clean) process.exit();

const apkcache = await Bun.file("./fdroid/tmp/apkcache.json").json();
await Bun.write(
  "./fdroid/tmp/apkcache.json",
  JSON.stringify(
    {
      METADATA_VERSION: apkcache.METADATA_VERSION,
      allow_disabled_algorithms: apkcache.allow_disabled_algorithms,
      ...Object.fromEntries(
        Iterator.from(new Bun.Glob("*.apk").scanSync("fdroid/repo"))
          .filter((name) => name in apkcache)
          .map((name) => [name, apkcache[name]]),
      ),
    },
    null,
    2,
  ),
);

const packagesFile = new Set(configs.map(({ file }) => file.fileAbsolutePath));
for await (const path of new Bun.Glob("**/*").scan({
  cwd: ".cache",
  onlyFiles: true,
  absolute: true,
})) {
  if (packagesFile.has(path)) continue;
  await rm(path);
}
