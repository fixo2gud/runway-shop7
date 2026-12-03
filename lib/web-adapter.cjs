'use strict';
/*  Runs the Node-style handler (req, res) inside a Netlify function (Web Request → Response). */
const { Readable } = require('stream');

function makeHandler(handle) {
  return async function (request, context) {
    const url = new URL(request.url);
    const buf = Buffer.from(await request.arrayBuffer());
    const headers = {};
    request.headers.forEach((v, k) => { headers[k] = v; });
    const ip = (context && context.ip) || headers['x-nf-client-connection-ip'] || (headers['x-forwarded-for'] || '').split(',')[0].trim() || '?';

    const req = Readable.from(buf.length ? [buf] : []);
    Object.assign(req, {
      method: request.method, url: url.pathname + url.search, headers,
      socket: { encrypted: true, remoteAddress: ip },
    });

    const res = {
      statusCode: 200, headersSent: false, writableEnded: false, _h: new Headers(), _chunks: [],
      writeHead(code, h) {
        this.statusCode = code;
        for (const [k, v] of Object.entries(h || {})) {
          if (Array.isArray(v)) { this._h.delete(k); v.forEach(x => this._h.append(k, x)); }
          else this._h.set(k, String(v));
        }
        this.headersSent = true; return this;
      },
      setHeader(k, v) {
        if (Array.isArray(v)) { this._h.delete(k); v.forEach(x => this._h.append(k, x)); }
        else this._h.set(k, String(v));
      },
      write(c) { if (c != null) this._chunks.push(Buffer.from(c)); return true; },
      end(c) { if (c != null) this._chunks.push(Buffer.from(c)); this.writableEnded = true; this.headersSent = true; return this; },
    };

    await handle(req, res);
    const body = Buffer.concat(res._chunks);
    const nullBody = [101, 204, 205, 304].includes(res.statusCode);
    return new Response(nullBody ? null : body, { status: res.statusCode, headers: res._h });
  };
}
module.exports = { makeHandler };
