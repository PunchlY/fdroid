const isGitHubApiRequest = new URLPattern({ hostname: "api.github.com" });

export function createHeaders(
  url: URLPatternInput,
  headers?: Partial<Record<string, string>>,
) {
  return {
    ...headers,
    ...(isGitHubApiRequest.test(url) && {
      authorization: `Bearer ${Bun.env.GITHUB_TOKEN}`,
    }),
  } as Record<string, string>;
}
