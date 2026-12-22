import { type IncomingMessage, Server } from 'node:http';

/**
 * Next.js passes a visitor's own X-Forwarded-For header on unchanged, so anyone could choose the IP address
 * in the audit trail and avoid rate limits. Like any proxy should, this server adds the address it really sees
 * at the end. The API counts from the end (TRUST_PROXY_HOPS).
 */
const emit = Server.prototype.emit as (this: Server, event: string | symbol, ...args: unknown[]) => boolean;
Server.prototype.emit = function (this: Server, event: string | symbol, ...args: unknown[]) {
  if (event === 'request') {
    const req = args[0] as IncomingMessage, sent = req.headers['x-forwarded-for'], ip = req.socket.remoteAddress;
    if (ip) req.headers['x-forwarded-for'] = sent ? `${String(sent)}, ${ip}` : ip;
  }
  return emit.call(this, event, ...args);
};
