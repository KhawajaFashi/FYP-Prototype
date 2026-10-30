import json
import unittest
from pathlib import Path
from tank_model import TankModel, TankControl, encode_telemetry

config=json.loads(Path('/app/tank-config.json').read_text())

class TankTests(unittest.TestCase):
    def test_modbus_v3_units_do_not_overflow_at_full_capacity(self):
        model=TankModel(config)
        model.volume=6000000
        model.inlet=True
        registers=encode_telemetry(model.snapshot(),TankControl(config),65535,config)
        self.assertEqual(registers,[10000,550,0,65535,3000,7000,9258,9629,6000,6000,0,3,360,890])
        with self.assertRaises(ValueError):
            encode_telemetry(model.snapshot(),TankControl(config),65536,config)

    def test_published_capacity_and_receipt_conversion(self):
        self.assertEqual(config['capacity_l'],6000000)
        self.assertEqual(config['maximum_receipt_m3_h'],890)
        model=TankModel(config)
        model.inlet=True
        model.advance(3600)
        self.assertAlmostEqual(model.volume,3550000)
        self.assertAlmostEqual(model.snapshot()['level_pct'],59.17,places=2)

    def test_independent_pumps_and_chosen_symmetric_transfer(self):
        model=TankModel(config)
        model.inlet=model.outlet=True
        model.advance(3600)
        self.assertEqual(model.volume,3000000)
        model.inlet=False
        model.advance(3600)
        self.assertAlmostEqual(model.volume,2450000)

    def test_stopped_state_and_elapsed_time_validation(self):
        model=TankModel(config)
        model.advance(3600)
        self.assertEqual(model.volume,3000000)
        for dt in [-1,float('nan'),float('inf')]:
            with self.assertRaises(ValueError):model.advance(dt)

    def test_bounds_account_for_excess_and_unserved_volume(self):
        model=TankModel(config)
        model.inlet=True
        model.advance(21600)
        self.assertEqual(model.volume,6000000)
        self.assertAlmostEqual(model.spilled,300000)
        model.inlet=False
        model.outlet=True
        model.advance(43200)
        self.assertEqual(model.volume,0)
        self.assertAlmostEqual(model.unserved,600000)

    def test_calculated_alarm_headroom_and_conservative_rounding(self):
        self.assertEqual(config['high_high_trip_pct'],96.29)
        self.assertEqual(config['high_alarm_pct'],92.58)
        # Independent expected volumes: 890 m3/h * 15/60 = 222.5 m3.
        trip=6000*(1-config['high_high_trip_pct']/100)
        alarm=6000*(1-config['high_alarm_pct']/100)
        self.assertAlmostEqual(trip,222.6)
        self.assertAlmostEqual(alarm,445.2)
        self.assertGreaterEqual(trip,222.5)
        self.assertGreaterEqual(alarm,445)

    def test_manual_demands_and_low_level_protection(self):
        controller=TankControl(config)
        self.assertTrue(controller.step(50,True,False)['fill'])
        self.assertFalse(controller.step(10,False,True)['draw'])

    def test_automatic_hysteresis(self):
        controller=TankControl(config)
        self.assertTrue(controller.step(50,False,False,True)['fill'])
        self.assertTrue(controller.step(70,False,False,True)['draw'])
        self.assertTrue(controller.step(50,False,False,True)['draw'])
        self.assertTrue(controller.step(30,False,False,True)['fill'])

    def test_high_high_trip_and_reset_permissives(self):
        controller=TankControl(config)
        self.assertFalse(controller.step(96.28,True,False)['tripped'])
        result=controller.step(96.29,True,False)
        self.assertTrue(result['tripped'])
        self.assertFalse(result['fill'])
        self.assertTrue(controller.step(89,True,False,reset=True)['tripped'])
        self.assertTrue(controller.step(89,False,False,automatic=True,reset=True)['tripped'])
        self.assertTrue(controller.step(91,False,False,reset=True)['tripped'])
        self.assertFalse(controller.step(89,False,False,reset=True)['tripped'])

    def test_invalid_setpoints_retain_last_valid_pair(self):
        controller=TankControl(config)
        self.assertTrue(controller.step(50,False,False,low=90,high=20)['invalid'])
        self.assertEqual((controller.low,controller.high),(30,70))
        self.assertFalse(controller.step(50,False,False,low=35,high=75)['invalid'])

    def test_explicit_demo_time_matches_physical_time_balance(self):
        accelerated=TankModel(config)
        physical=TankModel(config)
        accelerated.inlet=physical.inlet=True
        accelerated.advance(10*config['simulation_time_scale'])
        physical.advance(3600)
        self.assertAlmostEqual(accelerated.volume,physical.volume)
        self.assertEqual(accelerated.snapshot()['simulation_time_scale'],360)

unittest.main(verbosity=2)
