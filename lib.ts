const isGitHubApiRequest = new URLPattern({ hostname: "api.github.com" });

export function createHeaders(
  url: URLPatternInput,
  headers?: Record<string, string>,
) {
  return mkHeaders({
    "user-agent": "curl/8.0.0",
    ...headers,
    ...(isGitHubApiRequest.test(url) && {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    }),
  });
}

export function mkHeaders(headers?: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(headers ?? {}).filter(
      ([, value]) => value != null && value !== undefined,
    ),
  ) as Record<string, string>;
}
