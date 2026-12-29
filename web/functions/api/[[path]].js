export async function onRequest(context) {
  const upstream = new URL(context.request.url);
  upstream.protocol = "https:";
  upstream.hostname = "safefam-staging.14aug1995.workers.dev";
  upstream.port = "";
  return fetch(new Request(upstream.toString(), context.request));
}
