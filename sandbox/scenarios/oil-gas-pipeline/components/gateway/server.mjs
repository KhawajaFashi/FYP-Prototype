import http from 'node:http';
import net from 'node:net';
const upstream = new URL(process.env.UPSTREAM);
if (upstream.protocol === 'tcp:') {
  net.createServer(client => {
    const remote = net.connect({host:upstream.hostname,port:Number(upstream.port)});
    client.pipe(remote);remote.pipe(client);
    client.on('error',()=>remote.destroy());remote.on('error',()=>client.destroy());
    client.on('close',()=>remote.destroy());remote.on('close',()=>client.destroy());
  }).listen(Number(process.env.LISTEN_PORT || 502),'0.0.0.0');
} else {
function options(req) {
  if (!req.url.startsWith('/')) throw new Error('Only origin-form requests are accepted.');
  return {hostname: upstream.hostname, port: upstream.port, method: req.method, path: req.url, headers: {...req.headers, host: upstream.host}, timeout: 10000};
}
const server = http.createServer((req, res) => {
  try {
    const request = http.request(options(req), response => {res.writeHead(response.statusCode, response.headers);response.pipe(res);});
    request.on('timeout', () => request.destroy());
    request.on('error', () => {if (!res.headersSent) res.writeHead(502);res.end('Scenario service unavailable');});
    req.pipe(request);
  } catch {res.writeHead(400);res.end();}
});
server.on('upgrade', (req, socket, head) => {
  try {
    const request = http.request(options(req));
    request.on('upgrade', (response, remote, remoteHead) => {
      socket.write(`HTTP/1.1 ${response.statusCode} Switching Protocols\r\n` + Object.entries(response.headers).map(([k,v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
      if (remoteHead.length) socket.write(remoteHead);
      if (head.length) remote.write(head);
      remote.pipe(socket);socket.pipe(remote);
      socket.on('error', () => remote.destroy());remote.on('error', () => socket.destroy());
    });
    request.on('error', () => socket.destroy());request.end();
  } catch {socket.destroy();}
});
server.listen(8080, '0.0.0.0');
}
