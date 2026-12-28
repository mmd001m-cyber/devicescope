export interface Env {
  // Add bindings here when the staging D1/R2 resources are created.
}

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: JSON_HEADERS,
  });
}

export default {
  async fetch(request: Request, _env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/v1/health") {
      return json({
        ok: true,
        service: "safefam-staging",
        version: "0.1.0",
        timestamp: new Date().toISOString(),
      });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "content-type, authorization",
          "access-control-max-age": "600",
          "vary": "Origin",
        },
      });
    }

    return json(
      {
        ok: false,
        error: "NOT_FOUND",
        message: "The requested API route does not exist.",
      },
      404,
    );
  },
};
