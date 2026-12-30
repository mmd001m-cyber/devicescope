const API_ORIGIN = "https://work-auth-flow-hardening-safefam-staging.14aug1995.workers.dev";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/v1" || url.pathname.startsWith("/api/v1/")) {
      const upstreamUrl = new URL(url.pathname + url.search, API_ORIGIN);
      const headers = new Headers(request.headers);
      headers.delete("host");
      const init = {
        method: request.method,
        headers,
        redirect: "manual"
      };
      if (request.method !== "GET" && request.method !== "HEAD") {
        init.body = request.body;
      }
      return fetch(new Request(upstreamUrl, init));
    }

    return env.ASSETS.fetch(request);
  }
};
