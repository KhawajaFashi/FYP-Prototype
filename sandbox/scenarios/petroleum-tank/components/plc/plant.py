"""Isolated Level-0 process service. Only the PLC uses this internal interface."""
import json
import time
from pathlib import Path
from threading import Lock
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from tank_model import TankModel

config = json.loads(Path(__file__).with_name('tank-config.json').read_text())
model = TankModel(config)
lock = Lock()
last = time.monotonic()
expires = last


def update():
    global last
    now = time.monotonic()
    # Only inventory time is accelerated; the actuator watchdog remains wall-clock.
    model.advance(max(0, min(now, expires)-last) * config.get('simulation_time_scale', 1))
    if now > expires:
        model.inlet = model.outlet = False
    last = now


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path != '/state':
            return self.reply(404, {'error': 'Unknown endpoint'})
        with lock:
            update()
            self.reply(200, model.snapshot())

    def do_POST(self):
        global expires, last
        if self.path == '/reset':
            # Internal PLC-only network interface; reset to configured simulation defaults.
            if self.headers.get('Content-Length') != '2' or self.rfile.read(2) != b'{}':
                return self.reply(400, {'error': 'Reset requires an empty JSON object'})
            with lock:
                model.reset()
                last = expires = time.monotonic()
                self.reply(200, model.snapshot())
            return
        if self.path != '/actuators':
            return self.reply(404, {'error': 'Unknown endpoint'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if length <= 0 or length > 256:
                raise ValueError()
            body = json.loads(self.rfile.read(length))
            if set(body) != {'inlet', 'outlet'} or any(type(v) is not bool for v in body.values()):
                raise ValueError()
        except (ValueError, TypeError):
            return self.reply(400, {'error': 'Use only boolean inlet and outlet commands'})
        with lock:
            update()
            model.inlet, model.outlet = body['inlet'], body['outlet']
            expires = time.monotonic() + config['actuator_watchdog_s']
            self.reply(200, model.snapshot())

    def log_message(self, *_):
        pass


if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', 9001), Handler).serve_forever()
