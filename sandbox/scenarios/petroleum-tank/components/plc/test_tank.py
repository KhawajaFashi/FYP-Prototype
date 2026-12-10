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
        self.assertEqual(registers,[10000,550,0,65535,3000,7000,8000,9000,6000,6000,0,3,360,890])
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

    def test_operator_selected_thresholds_are_not_standard_percentages(self):
        self.assertEqual(config['high_alarm_pct'],80)
        self.assertEqual(config['high_high_trip_pct'],90)
        self.assertEqual(config['low_low_pct'],30)
        self.assertIn('operator-selected',config['parameter_origin'])

    def test_warning_and_critical_boundaries_and_independent_recovery(self):
        c=TankControl(config)
        self.assertFalse(c.step(79.99,True,False)['high_alarm'])
        warning=c.step(80,True,False)
        self.assertTrue(warning['high_alarm']);self.assertTrue(warning['fill'])
        self.assertFalse(warning['tripped'])
        self.assertTrue(c.step(89.99,True,False)['fill'])
        trip=c.step(90,True,True)
        self.assertTrue(trip['tripped']);self.assertFalse(trip['fill']);self.assertTrue(trip['draw'])
        self.assertTrue(c.step(85,False,True)['draw'])
        self.assertFalse(c.step(30,False,True)['draw'])
        self.assertFalse(c.step(29.99,False,True)['draw'])
        self.assertFalse(c.step(29.99,False,False)['tripped'])
        recovery=c.step(29.99,True,True)
        self.assertTrue(recovery['fill']);self.assertFalse(recovery['draw'])

    def test_auto_recovers_after_trip_even_with_old_filling_state(self):
        c=TankControl(config);c.tripped=True;c.filling=False
        self.assertTrue(c.step(85,False,False,automatic=True)['draw'])
        self.assertFalse(c.step(30,False,False,automatic=True)['draw'])

    def test_manual_demands_and_low_level_protection(self):
        controller=TankControl(config)
        self.assertTrue(controller.step(50,True,False)['fill'])
        self.assertFalse(controller.step(30,False,True)['draw'])

    def test_automatic_hysteresis(self):
        controller=TankControl(config)
        self.assertTrue(controller.step(50,False,False,True)['fill'])
        self.assertTrue(controller.step(70,False,False,True)['draw'])
        self.assertTrue(controller.step(50,False,False,True)['draw'])
        self.assertTrue(controller.step(30,False,False,True)['fill'])

    def test_high_interlock_clears_and_low_level_permits_receipt(self):
        controller=TankControl(config)
        self.assertTrue(controller.step(90,True,True)['tripped'])
        for level in [89.99,79,60,29]:
            state=controller.step(level,True,True)
            self.assertFalse(state['tripped'])
            self.assertTrue(state['fill'])
            self.assertEqual(state['draw'],level>30)
            self.assertEqual(state['high_alarm'],level>=80)

    def test_reset_restores_process_and_controller_defaults(self):
        model=TankModel(config);control=TankControl(config)
        model.inlet=model.outlet=True;model.volume=1740000;model.spilled=100
        control.tripped=True;control.low=35;control.high=75;control.filling=False
        model.reset();control.reset()
        self.assertEqual(model.snapshot()['level_pct'],50)
        self.assertFalse(model.inlet);self.assertFalse(model.outlet)
        self.assertEqual(model.spilled,0)
        self.assertEqual((control.low,control.high),(30,70))
        self.assertFalse(control.tripped)
        state=control.step(50,False,False)
        self.assertFalse(any(state[k] for k in ['fill','draw','tripped','high_alarm','low_alarm']))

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
