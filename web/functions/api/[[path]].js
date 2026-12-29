export async function onRequest(context) {
  const incoming = context.request;
  const upstream = new URL(incoming.url);
  upstream.protocol = "https:";
  upstream.hostname = "safefam-staging.14aug1995.workers.dev";
  upstream.port = "";

  // Preserve the original HTTP method, headers and request body explicitly.
  // Passing a Request object as RequestInit can lose method/body in some runtimes.
  const init = {
    method: incoming.method,
    headers: new Headers(incoming.headers),
    redirect: "manual"
  };

  if (incoming.method !== "GET" && incoming.method !== "HEAD") {
    init.body = incoming.body;
  }

  return fetch(new Request(upstream.toString(), init));
}
