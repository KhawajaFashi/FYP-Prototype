"""SCASS Modbus endpoint with a deterministic educational pipeline process.

No real plant or device connections. Addresses are zero-based on the wire.
HR0 pressure kPa, HR1 flow m3/h, HR2 trip threshold, HR3 scan count.
Coil0 pump demand, Coil1 valve open, Coil2 high pressure trip.
"""
import asyncio
import json
import logging
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pymodbus.datastore import ModbusSequentialDataBlock, ModbusSlaveContext, ModbusServerContext
import scass_modbus_server as scass

logging.basicConfig(level=logging.INFO)
logging.getLogger('pymodbus').setLevel(logging.DEBUG)
context = ModbusSlaveContext(
    di=ModbusSequentialDataBlock(0, [0] * 16),
    co=ModbusSequentialDataBlock(0, [1, 1, 0] + [0] * 13),
    hr=ModbusSequentialDataBlock(0, [5000, 600, 8000, 0] + [0] * 12),
    ir=ModbusSequentialDataBlock(0, [0] * 16), zero_mode=True)
scass.store = ModbusServerContext(slaves=context, single=True)

def snapshot():
    registers = context.getValues(3, 0, 4)
    coils = context.getValues(1, 0, 3)
    return dict(pressure_kpa=registers[0], flow_m3h=registers[1], trip_kpa=registers[2], scan=registers[3], pump=bool(coils[0]), valve=bool(coils[1]), alarm=bool(coils[2]))

class Health(BaseHTTPRequestHandler):
    def do_GET(self):
        payload = json.dumps(snapshot()).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(payload)
    def log_message(self, *_): pass

async def scan():
    while True:
        pressure, _, threshold, counter = context.getValues(3, 0, 4)
        pump = bool(context.getValues(1, 0, 1)[0])
        alarm = pressure >= threshold
        valve = pump and not alarm
        context.setValues(3, 1, [600 if valve else 0])
        context.setValues(3, 3, [(counter + 1) % 65536])
        context.setValues(1, 1, [valve, alarm])
        print(json.dumps({'event': 'plc_scan', **snapshot()}), flush=True)
        await asyncio.sleep(1)

async def main():
    Thread(target=ThreadingHTTPServer(('0.0.0.0', 9000), Health).serve_forever, daemon=True).start()
    await asyncio.gather(scan(), scass.run_async_server())

if __name__ == '__main__': asyncio.run(main())
