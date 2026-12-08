import Type from "typebox";
import Value from "typebox/value";

export const type = "http";

const release = Value.Parse(
  Type.Object({
    file: Type.String(),
    versionCode: Type.Number(),
    publishedAt: Type.Number(),
    notes: Type.Array(Type.String()),
  }),
  await (
    await fetch(
      "https://relay.punchly.eu.org/https://backtrace.laplace.icu/app/android/latest",
    )
  ).json(),
);

export const url = `https://backtrace.laplace.icu/app/android/${release.file}`;

export const buildTimeUrl = `https://relay.punchly.eu.org/${url}`;

export const summary =
  "在手机上浏览与观看存档、翻阅评论区存档，粘贴链接即可一键存档";

export const website = "https://laplace.icu/";

export const changelog = release.notes.join("\n");

export const ids = [release.versionCode, release.publishedAt];
