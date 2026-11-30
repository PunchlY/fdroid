import Type from "typebox";
import Value from "typebox/value";

export const type = "http";

const release = Value.Parse(
  Type.Object({
    version_code: Type.Number(),
    download_url: Type.String({ format: "uri" }),
    changelog: Type.String(),
    update_time: Type.String(),
  }),
  await (
    await fetch("https://twilight-homepage.pages.dev/data.json")
  ).json(),
);

export const url = release.download_url;

export const summary = "多功能安卓工具箱";

export const website = "https://twilight-homepage.pages.dev";

export const changelog = release.changelog;

export const ids = [release.version_code, release.update_time];
