const isGitHubApiRequest = new URLPattern({ hostname: "api.github.com" });

export function createHeaders(
  url: URLPatternInput,
  headers?: Partial<Record<string, string>>,
) {
  return {
    "user-agent": "curl/8.0.0",
    ...headers,
    ...(isGitHubApiRequest.test(url) && {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    }),
  } as Record<string, string>;
}
