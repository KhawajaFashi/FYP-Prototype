"""Constant-density inventory balance; independent of Modbus and the HMI.

Represents an atmospheric petroleum receipt/transfer tank, not gas hydraulics.
Parameters have per-value provenance; derived thresholds are educational, not safety design.
"""
import math


def encode_telemetry(plant, control, counter, config):
    """Map v3: percent x100, flows m3/h, inventory/capacity whole m3."""
    registers = [round(plant['level_pct']*100), round(plant['inlet_l_s']*3.6),
        round(plant['outlet_l_s']*3.6), counter, round(control.low*100),
        round(control.high*100), round(config['high_alarm_pct']*100),
        round(config['high_high_trip_pct']*100), round(plant['volume_l']/1000),
        round(config['capacity_l']/1000), plant['tick'], 3,
        config['simulation_time_scale'], config['maximum_receipt_m3_h']]
    if any(type(v) is not int or not 0 <= v <= 65535 for v in registers):
        raise ValueError('Tank telemetry exceeds the UInt16 Modbus contract')
    return registers


class TankModel:
    def __init__(self, config):
        self.config = config
        self.reset()

    def reset(self):
        config = self.config
        self.volume = float(config['initial_volume_l'])
        self.inlet = False
        self.outlet = False
        self.tick = 0
        self.spilled = 0.0
        self.unserved = 0.0

    def advance(self, dt):
        if not math.isfinite(dt) or dt < 0:
            raise ValueError('Invalid elapsed simulation time')
        incoming = self.config['inlet_rate_l_s'] if self.inlet else 0
        outgoing = self.config['outlet_rate_l_s'] if self.outlet else 0
        proposed = self.volume + (incoming - outgoing) * dt
        self.spilled += max(0, proposed - self.config['capacity_l'])
        self.unserved += max(0, -proposed)
        self.volume = min(self.config['capacity_l'], max(0, proposed))
        self.tick = (self.tick + 1) % 65536

    def snapshot(self):
        return dict(scenario=self.config['scenario'], volume_l=round(self.volume, 2),
                    capacity_l=self.config['capacity_l'], level_pct=round(100*self.volume/self.config['capacity_l'], 2),
                    inlet_l_s=self.config['inlet_rate_l_s'] if self.inlet else 0,
                    outlet_l_s=self.config['outlet_rate_l_s'] if self.outlet else 0,
                    inlet_open=self.inlet, outlet_open=self.outlet, tick=self.tick,
                    spilled_l=round(self.spilled, 2), unserved_l=round(self.unserved, 2),
                    numerical_revision=self.config.get('numerical_revision', 'legacy'),
                    simulation_time_scale=self.config.get('simulation_time_scale', 1))


class TankControl:
    def __init__(self, config):
        self.config = config
        self.reset()

    def reset(self):
        config = self.config
        self.tripped = False
        self.filling = True
        self.low = config['low_setpoint_pct']
        self.high = config['high_setpoint_pct']

    def step(self, level, fill_demand, draw_demand, automatic=False, reset=False, low=None, high=None):
        invalid = False
        if low is not None and high is not None:
            if 0 < low < high < self.config['high_alarm_pct']:
                self.low, self.high = low, high
            else:
                invalid = True
        # This demo uses a live level interlock, not a remembered high-level latch.
        self.tripped = level >= self.config['high_high_trip_pct']
        if automatic:
            # High receipt trip must never inhibit transfer/recovery.
            if self.tripped or level >= self.high:
                self.filling = False
            elif level <= self.low:
                self.filling = True
            fill_demand, draw_demand = self.filling, not self.filling
        fill = bool(fill_demand and not self.tripped)
        draw = bool(draw_demand and level > self.config['low_low_pct'])
        return dict(fill=fill, draw=draw, tripped=self.tripped,
                    high_alarm=level >= self.config['high_alarm_pct'],
                    low_alarm=level <= self.config['low_low_pct'], invalid=invalid)
