import { DurableObject } from 'cloudflare:workers';

// One room per circle. It only relays events to members who have the chat open;
// D1 stays the source of truth. Sockets hibernate, so an idle chat costs nothing.
export class CircleRoom extends DurableObject {
  async fetch(request: Request): Promise<Response> {
    const userId = request.headers.get('X-User-Id');
    if (!userId || request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected websocket', { status: 426 });
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [userId]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async broadcast(event: string): Promise<void> {
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send(event); } catch { /* already closing */ }
    }
  }

  // Called when someone leaves, or for everyone when a circle is deleted.
  async disconnect(userId?: string): Promise<void> {
    for (const socket of userId ? this.ctx.getWebSockets(userId) : this.ctx.getWebSockets()) {
      try { socket.close(4003, 'No longer a member'); } catch { /* already closing */ }
    }
  }

  // Messages are sent through the API, so anything a client sends here is ignored.
  async webSocketMessage(): Promise<void> {}
  async webSocketClose(socket: WebSocket, code: number): Promise<void> {
    try { socket.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed */ }
  }
}
