"""Virtual PLC: command coils -> interlocks -> separate tank process -> telemetry.

Wire addresses are zero-based; see docs/petroleum-tank-scenario.md for the map.
This software trip is NOT an independent or certified safety system.
"""
import asyncio
import json
import logging
import os
import urllib.request
from pathlib import Path
from threading import Thread
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pymodbus.datastore import ModbusSequentialDataBlock, ModbusSlaveContext, ModbusServerContext
import scass_modbus_server as scass
from tank_model import TankControl, encode_telemetry

logging.basicConfig(level=logging.INFO)
config = json.loads(Path(__file__).with_name('tank-config.json').read_text())
control = TankControl(config)
context = ModbusSlaveContext(di=ModbusSequentialDataBlock(0, [0]*32),
    co=ModbusSequentialDataBlock(0, [0]*32), hr=ModbusSequentialDataBlock(0, [0]*32),
    ir=ModbusSequentialDataBlock(0, [0]*32), zero_mode=True)
context.setValues(3, 4, [int(control.low*100), int(control.high*100)])
scass.store = ModbusServerContext(slaves=context, single=True)
state = {'connected': False, 'scenario': config['scenario']}
counter = 0


def plant_request(route, body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(os.environ.get('CRUCIBLE_PROCESS_URL', 'http://tank-process:9001')+route, data=data, headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(request, timeout=1.5) as response:
        return json.loads(response.read(8192))


def scan_once():
    global state, counter
    commands = context.getValues(1, 0, 4)
    if commands[3]:
        # One reset command clears held pump requests, automatic mode and the process.
        # It is always handled, even if the operator left receipt or transfer requested.
        context.setValues(1, 0, [False]*4)
        control.reset()
        context.setValues(3, 4, [int(control.low*100), int(control.high*100)])
        plant = plant_request('/reset', {})
        commands = [False]*4
    else:
        plant = plant_request('/state')
    low, high = context.getValues(3, 4, 2)
    outputs = control.step(plant['level_pct'], *map(bool, commands[:2]),
        automatic=bool(commands[2]), reset=bool(commands[3]), low=low/100, high=high/100)
    context.setValues(1, 3, [False])
    # Clear rejected manual demands so they cannot silently restart on recovery.
    if outputs['tripped'] and commands[0]:
        context.setValues(1, 0, [False])
    if outputs['low_alarm'] and commands[1]:
        context.setValues(1, 1, [False])
    plant = plant_request('/actuators', {'inlet': outputs['fill'], 'outlet': outputs['draw']})
    counter = (counter+1) % 65536
    telemetry = encode_telemetry(plant, control, counter, config)
    context.setValues(3, 0, telemetry)
    context.setValues(1, 8, [outputs['fill'], outputs['draw'], outputs['fill'], outputs['draw'],
        outputs['high_alarm'], outputs['tripped'], outputs['low_alarm'], True, outputs['invalid']])
    state = {'connected': True, **plant, 'scan': counter, **outputs}
    print(json.dumps({'event':'tank_scan', **state}), flush=True)


class Health(BaseHTTPRequestHandler):
    def do_GET(self):
        data = json.dumps(state).encode()
        self.send_response(200 if state['connected'] else 503)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(data)
    def log_message(self, *_):
        pass


async def scan():
    global state
    while True:
        try:
            await asyncio.to_thread(scan_once)
        except Exception as error:
            context.setValues(1, 0, [False]*4)  # Never resume held requests after process-link loss.
            context.setValues(1, 8, [False]*8)
            state = {'connected': False, 'scenario':config['scenario'], 'error':'Tank process unavailable'}
            logging.warning('Tank process unavailable: %s', type(error).__name__)
        await asyncio.sleep(0.5)


async def main():
    Thread(target=ThreadingHTTPServer(('0.0.0.0', 9000), Health).serve_forever, daemon=True).start()
    await asyncio.gather(scan(), scass.run_async_server())


if __name__ == '__main__':
    asyncio.run(main())
