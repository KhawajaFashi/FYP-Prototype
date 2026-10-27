"""Constant-density inventory balance; independent of Modbus and the HMI.

Represents an atmospheric petroleum receipt/transfer tank, not gas hydraulics.
Configuration values are declared educational assumptions, not safety design.
"""
import math


class TankModel:
    def __init__(self, config):
        self.config = config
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
                    spilled_l=round(self.spilled, 2), unserved_l=round(self.unserved, 2))


class TankControl:
    def __init__(self, config):
        self.config = config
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
        if level >= self.config['high_high_trip_pct']:
            self.tripped = True
        if reset and not fill_demand and not automatic and level <= self.config['trip_reset_below_pct']:
            self.tripped = False
        if automatic:
            if level >= self.high:
                self.filling = False
            elif level <= self.low:
                self.filling = True
            fill_demand, draw_demand = self.filling, not self.filling
        fill = bool(fill_demand and not self.tripped)
        draw = bool(draw_demand and level > self.config['low_low_pct'])
        return dict(fill=fill, draw=draw, tripped=self.tripped,
                    high_alarm=level >= self.config['high_alarm_pct'],
                    low_alarm=level <= self.config['low_low_pct'], invalid=invalid)
