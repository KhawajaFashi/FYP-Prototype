import json
import unittest
from pathlib import Path
from tank_model import TankModel, TankControl

config=json.loads(Path('/app/tank-config.json').read_text())


class TankTests(unittest.TestCase):
    def test_mass_balance_and_independent_pumps(self):
        model=TankModel(config)
        model.inlet=True
        model.advance(2)
        self.assertEqual(model.volume,10400)
        model.outlet=True
        model.advance(2)
        self.assertEqual(model.volume,10480)
        model.inlet=False
        model.advance(3)
        self.assertEqual(model.volume,10000)

    def test_stopped_state_and_elapsed_time_validation(self):
        model=TankModel(config)
        model.advance(5)
        self.assertEqual(model.volume,10000)
        for dt in [-1,float('nan'),float('inf')]:
            with self.assertRaises(ValueError):model.advance(dt)

    def test_inventory_bounds_account_for_excess_and_unserved_volume(self):
        model=TankModel(config)
        model.inlet=True
        model.advance(60)
        self.assertEqual(model.volume,20000)
        self.assertEqual(model.spilled,2000)
        model.inlet=False
        model.outlet=True
        model.advance(130)
        self.assertEqual(model.volume,0)
        self.assertEqual(model.unserved,800)

    def test_manual_demands_and_low_level_protection(self):
        controller=TankControl(config)
        result=controller.step(50,True,False)
        self.assertTrue(result['fill'])
        self.assertFalse(result['draw'])
        self.assertFalse(controller.step(10,False,True)['draw'])

    def test_automatic_hysteresis(self):
        controller=TankControl(config)
        self.assertTrue(controller.step(50,False,False,True)['fill'])
        self.assertTrue(controller.step(70,False,False,True)['draw'])
        self.assertTrue(controller.step(50,False,False,True)['draw'])
        self.assertTrue(controller.step(30,False,False,True)['fill'])

    def test_high_high_trip_is_latched_and_reset_has_permissives(self):
        controller=TankControl(config)
        result=controller.step(90,True,False)
        self.assertTrue(result['tripped'])
        self.assertFalse(result['fill'])
        self.assertTrue(controller.step(84,True,False,reset=True)['tripped'])
        self.assertTrue(controller.step(84,False,False,automatic=True,reset=True)['tripped'])
        self.assertTrue(controller.step(86,False,False,reset=True)['tripped'])
        self.assertFalse(controller.step(84,False,False,reset=True)['tripped'])

    def test_invalid_setpoints_do_not_replace_last_valid_settings(self):
        controller=TankControl(config)
        self.assertTrue(controller.step(50,False,False,low=90,high=20)['invalid'])
        self.assertEqual((controller.low,controller.high),(30,70))
        self.assertFalse(controller.step(50,False,False,low=35,high=75)['invalid'])
        self.assertEqual((controller.low,controller.high),(35,75))


unittest.main(verbosity=2)
