/**
 * DRAFT ONLY — NOT WIRED INTO LIVE worker.js OR wrangler.toml YET.
 * Review plan limits and approve before deploying Cloudflare Durable Objects.
 *
 * Implements Gemini's ProjectRoom Durable Object (WebSocket Hibernation API)
 * with a scoped room key (separate from ADMIN_KEY) so remote subagents can
 * drive S01..S10 cursors online via POST /api/room/:projectId/event.
 *
 * wrangler.toml additions when approved:
 *   [[durable_objects.bindings]]
 *   name = "PROJECT_ROOM"
 *   class_name = "ProjectRoom"
 *
 *   [[migrations]]
 *   tag = "v1"
 *   new_sqlite_classes = ["ProjectRoom"]
 */
const MAX_EVENTS = 2000;

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  };
}

function constantTimeEq(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export class ProjectRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.events = null;
  }

  async ensureLoaded() {
    if (this.events !== null) return;
    const saved = await this.state.storage.get('events');
    this.events = Array.isArray(saved) ? saved : [];
  }

  async persistAndBroadcast(ev) {
    await this.ensureLoaded();
    this.events.push(ev);
    if (this.events.length > MAX_EVENTS) this.events.shift();
    await this.state.storage.put('events', this.events);
    const msg = JSON.stringify(ev);
    for (const ws of this.state.getWebSockets()) {
      try { ws.send(msg); } catch (_) {}
    }
  }

  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() });
    const url = new URL(request.url);
    const expectedKey = this.env.SWARM_ROOM_KEY || this.env.ADMIN_KEY || '';
    if (expectedKey) {
      const auth = request.headers.get('Authorization') || '';
      const supplied = auth.startsWith('Bearer ') ? auth.slice(7) : (url.searchParams.get('key') || '');
      if (!constantTimeEq(supplied, expectedKey)) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders(), 'Content-Type': 'application/json' }
        });
      }
    }

    if (url.pathname.endsWith('/ws')) {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.state.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    if (url.pathname.endsWith('/replay') && request.method === 'GET') {
      await this.ensureLoaded();
      return new Response(JSON.stringify({ ok: true, count: this.events.length, events: this.events }), {
        headers: { ...corsHeaders(), 'Content-Type': 'application/json' }
      });
    }

    if ((url.pathname.endsWith('/event') || url.pathname.endsWith('/events')) && request.method === 'POST') {
      const body = await request.json();
      const list = Array.isArray(body) ? body : (Array.isArray(body.events) ? body.events : [body]);
      for (const ev of list) await this.persistAndBroadcast(ev);
      return new Response(JSON.stringify({ ok: true, accepted: list.length }), {
        headers: { ...corsHeaders(), 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ error: 'Not found' }), {
      status: 404,
      headers: { ...corsHeaders(), 'Content-Type': 'application/json' }
    });
  }

  webSocketMessage(_ws, _msg) {}
  webSocketClose() {}
}
