import { authenticateAccessRequest } from '../../_shared/auth.js';

export async function onRequest(context) {
  const identity = await authenticateAccessRequest(context);
  if (identity.response) return identity.response;
  if (!identity.isOwner) return new Response('Owner access required', {
    status: 403,
    headers: { 'Cache-Control': 'no-store' },
  });
  const response = await context.next();
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Cityscape-Build', 'cityscape-street-and-textures-20261212');
  return new Response(response.body, { status: response.status, headers });
}
