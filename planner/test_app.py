import json
import hashlib
import os
import copy
import unittest
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient
from app import create_app, plan_schema, detailed_schema, detailed_system, detailed_prompt_hash, control_example, CONTROL_EXAMPLES_SHA256
import control_guidance


class PlannerTests(unittest.TestCase):
    def control_context(self, observer=None, value=None):
        value = {"select": "owner_approved_boolean_after_current_baseline"} if value is None else value
        wire = {"method": "POST", "route": "/api/setTagValue", "body": {"tags": [{"id": "fillDemand", "value": value}]}}
        return {"contextVersion": "phase4-detailed-v1", "operations": [{"candidateId": "c01", "operation": {"kind": "fuxa_control_authorization", "allowedValues": [False, True], "bindings": {"type": "Bool"}, "maximumCommands": 3}, "requiredActions": list(control_guidance.ACTION_HINTS)}],
                "facts": [{"id": "e01", "kind": "configuration", "qualification": "historical_only", "advisoryConflict": "unresolved"}],
                "contracts": {"requests": [{"id": "q-restricted", "wire": copy.deepcopy(wire)}, {"id": "q-permitted", "wire": copy.deepcopy(wire)}], "requestOrder": ["q-restricted", "q-permitted"], "prerequisiteState": "blocked_readback" if observer is False else "blocked_policy", "readback": {"id": "rb-independent", "available": observer}, "recovery": {"id": "restore-recorded-command"}, "outcomes": {"codes": ["authorized_pair", "prohibited_success", "insufficient_evidence", "permitted_functional_mismatch"]}, "evidenceUse": {"passive": "coverage_not_recorded"}, "narrativeMode": "contract-owned-outcomes-recovery-v1"}}

    def test_control_view_removes_only_type_choices_and_binds_both_requests_to_unresolved_v(self):
        context = self.control_context(); before = copy.deepcopy(context)
        view, brief = control_guidance.control_input(context)
        expected = copy.deepcopy(context); del expected["operations"][0]["operation"]["allowedValues"]
        self.assertEqual(view, expected); self.assertEqual(context, before)
        self.assertEqual(brief["symbols"]["V"]["state"], "unresolved_owner_approval")
        self.assertEqual([r["valueRef"] for r in brief["futureTest"]["requests"]], ["V", "V"])
        self.assertEqual(brief["currentExecution"]["independentObserver"], None)
        self.assertEqual(brief["providerViewOmissions"]["paths"], ["operations[0].operation.allowedValues"])

    def test_unavailable_observer_blocks_current_writes_but_preserves_future_state_comparisons_and_branches(self):
        context = self.control_context(observer=False); view, brief = control_guidance.control_input(context)
        self.assertIs(view["contracts"]["readback"]["available"], False)
        self.assertFalse(brief["currentExecution"]["approved"])
        self.assertEqual(brief["currentExecution"]["prerequisiteState"], "blocked_readback")
        future = brief["futureTest"]
        self.assertIn("CURRENT context stays blocked", future["condition"])
        self.assertEqual(future["stateComparisons"], {"afterRestricted": "fillDemand == B", "afterPermittedBeforeRestore": "fillDemand == V", "afterRestore": "fillDemand == B"})
        self.assertIn("CONTINUE", future["branches"]["restricted_denied_and_state_unchanged"])
        self.assertIn("SKIP", future["branches"]["restricted_prohibited_effect"])
        self.assertIn("RESTORE", future["branches"]["after_any_permitted_trial"])

    def test_known_approved_false_stays_false_and_mismatched_or_extra_writes_are_rejected(self):
        context = self.control_context(value=False)
        self.assertIs(control_guidance.control_input(context)[1]["symbols"]["V"]["value"], False)
        for mutate in [lambda c: c["contracts"]["requests"][1]["wire"]["body"]["tags"][0].update(value=True), lambda c: c["contracts"]["requests"][0]["wire"]["body"]["tags"].append({"id": "level", "value": 55})]:
            bad = copy.deepcopy(context); mutate(bad)
            with self.assertRaises(ValueError): control_guidance.control_input(bad)

    def test_effective_control_input_is_returned_hashed_and_instructions_remain_model_authored(self):
        data = self.request_data(); data["context"] = self.control_context(observer=False)
        with self.client() as client:
            response = client.post("/v1/plan", json=data); self.assertEqual(response.status_code, 200)
            answer = response.json(); actual = self.payload["messages"][1]["content"]
            self.assertEqual(answer["modelInput"], actual)
            self.assertEqual(answer["generator"]["modelInputHash"], hashlib.sha256(actual.encode()).hexdigest())
            self.assertEqual(answer["generator"]["controlGuidance"]["currentBlocker"], "blocked_readback")
            self.assertIsNone(answer["generator"]["controlReference"])
            steps = self.payload["format"]["properties"]["tests"]["items"]["properties"]["procedure"]["properties"]
            for action, step in steps.items():
                instruction = step["properties"]["instruction"]
                self.assertEqual(instruction["type"], "string"); self.assertIn("description", instruction)
                self.assertNotIn("enum", instruction); self.assertNotIn("const", instruction)
            self.assertEqual(answer["proposal"]["tests"][0]["procedure"][0]["instruction"], "Conditional record_baseline")

    def test_control_examples_follow_contract_state_not_case_labels_and_do_not_leak_to_reads(self):
        context = {"evaluation": {"caseId": "F03"}, "operations": [{"operation": {"kind": "fuxa_control_authorization"}}], "contracts": {"readback": {"available": None}, "policyEvidence": {"status": "unknown"}}}
        self.assertEqual(control_example(context)["id"], "F02")
        context["operations"][0]["operation"]["approvedTestValue"] = False
        context["contracts"]["policyEvidence"]["status"] = "verified_isolated_fixture"
        self.assertEqual(control_example(context)["id"], "F03")
        context["contracts"]["readback"]["available"] = False
        self.assertEqual(control_example(context)["id"], "F04")
        self.assertIn("BLOCKED", detailed_system(context))
        context["operations"][0]["operation"]["kind"] = "fuxa_tag_read"
        self.assertIsNone(control_example(context))
        self.assertNotIn("WORKED REFERENCE", detailed_system(context))
        with self.client() as client:
            self.assertEqual(client.get("/v1/status").json()["controlExamplesHash"], CONTROL_EXAMPLES_SHA256)

    def test_effective_system_prompt_contains_only_the_selected_operation_family(self):
        prompt = lambda kind: detailed_system({"operations": [{"operation": {"kind": kind}}]})
        control = prompt("fuxa_control_authorization")
        self.assertIn("SAME V", control)
        self.assertIn("Normal permitted trial ALSO recovers B", control)
        for kind in ["fuxa_tag_read", "modbus_read", "observe_communication", "link_recovery"]:
            self.assertNotIn("permitted effect must match approved command value", prompt(kind))
            self.assertNotIn("three-command budget", prompt(kind))
        self.assertIn("CURRENT runtime timestamps", prompt("observe_communication"))
        self.assertIn("not an acceptance deadline", prompt("link_recovery"))
        self.assertEqual(len(detailed_prompt_hash()), 64)

    def test_typed_contract_schema_selects_only_supplied_request_ids_and_separates_outcome_classes(self):
        contracts = {"requests": [{"id": "q-restricted"}, {"id": "q-permitted"}], "requestOrder": ["q-restricted", "q-permitted"],
                     "readback": {"id": "rb-independent"}, "recovery": {"id": "no-state-change"},
                     "outcomes": {"codes": ["authorized_pair", "prohibited_success", "insufficient_evidence", "permitted_functional_mismatch"]},
                     "evidenceUse": {"passive": "not_collected"}}
        schema = detailed_schema([{"candidateId": "c01", "requiredActions": ["record_baseline", "verify_policy", "send_restricted_request", "send_permitted_request"]}], ["e01"], contracts)
        c = schema["properties"]["tests"]["items"]["properties"]["contract"]
        self.assertEqual(c["properties"]["requestRefs"]["minItems"], 2)
        self.assertEqual(c["properties"]["requestRefs"]["items"]["enum"], contracts["requestOrder"])
        self.assertIn("functionalMismatch", c["properties"]["outcomeRules"]["required"])
        self.assertNotIn("wire", c["properties"])
        contracts["narrativeMode"] = "contract-owned-outcomes-recovery-v1"
        projected = detailed_schema([{"candidateId": "c01", "requiredActions": ["record_baseline", "verify_policy", "send_restricted_request", "send_permitted_request"]}], ["e01"], contracts)
        fields = projected["properties"]["tests"]["items"]["properties"]
        for name in ["pass", "fail", "inconclusive", "recovery"]:
            self.assertNotIn(name, fields)

    def request_data(self):
        return {"requestId": str(uuid4()), "contextHash": "a" * 64,
                "context": {"contextVersion": "phase4-v1", "candidates": [{"id": "c01", "description": "Untrusted asset text"}]}}

    def client(self, mode="valid"):
        self.calls = []

        def handler(request):
            self.calls.append(request)
            if request.url.path == "/api/tags":
                return httpx.Response(200, json={"models": [] if mode == "missing" else [{"name": "gemma4:12b", "digest": "b" * 64}]})
            self.payload = json.loads(request.content)
            if mode == "timeout":
                raise httpx.ReadTimeout("timeout")
            data = {"done": True, "prompt_eval_count": 7500 if mode == "large-prompt" else 6851 if mode == "calibrated-prompt" else 150, "eval_count": 100, "message": {"content": json.dumps({"title": "Proposal", "summary": "Review context", "steps": [{"id": "s1", "candidateId": "c01", "dependsOn": [], "rationale": "Review recorded evidence.", "expectedEvidence": "Verified prerequisites."}], "limitations": ["No execution."]})}}
            if "tests" in self.payload["format"]["properties"]:
                props = self.payload["format"]["properties"]["tests"]["items"]["properties"]
                procedure = {action: {"instruction": "Conditional " + action, "evidenceRefs": ["e01"]}
                             for action in props["procedure"]["required"]}
                if mode == "missing-action":
                    procedure.pop(next(iter(procedure)))
                data["message"]["content"] = json.dumps({"tests": [{"candidateId": "c01", "procedure": procedure}]})
            if mode == "malformed":
                data["message"]["content"] = "not json"
            if mode == "tool":
                data["message"]["tool_calls"] = [{"function": {"name": "execute"}}]
            if mode == "truncated":
                data["done_reason"] = "length"
            return httpx.Response(200, json=data)

        with patch.dict(os.environ, {"CRUCIBLE_PLANNER_MODEL": "gemma4:12b", "CRUCIBLE_OLLAMA_URL": "http://127.0.0.1:11434"}):
            return TestClient(create_app(httpx.MockTransport(handler)))

    def test_status_and_health_do_not_generate(self):
        with self.client() as client:
            self.assertFalse(client.get("/health").json()["attackExecution"])
            self.assertTrue(client.get("/v1/status").json()["available"])
            self.assertTrue(all(r.url.path == "/api/tags" for r in self.calls))

    def test_structured_local_model_request_is_bound_and_has_no_tools(self):
        data = self.request_data()
        with self.client() as client:
            response = client.post("/v1/plan", json=data)
            self.assertEqual(response.status_code, 200)
            result = response.json()
            self.assertEqual(result["requestId"], data["requestId"])
            self.assertEqual(result["contextHash"], data["contextHash"])
            self.assertFalse(result["attackExecution"])
            self.assertEqual(result["generator"]["provider"], "ollama")
            self.assertFalse(self.payload["stream"])
            self.assertFalse(self.payload["think"])
            self.assertNotIn("tools", self.payload)
            self.assertEqual(self.payload["format"], plan_schema(["c01"]))

    def test_provider_grammar_excludes_prerequisite_and_candidate_dependency_ids(self):
        with self.client() as client:
            self.assertEqual(client.post("/v1/plan", json=self.request_data()).status_code, 200)
            properties = self.payload["format"]["properties"]["steps"]["items"]["properties"]
            permitted = properties["dependsOn"]["items"]["enum"]
            self.assertEqual(set(permitted), set(properties["id"]["enum"]))
            for foreign_id in ["p1", "c01", "s0", "s7"]:
                self.assertNotIn(foreign_id, permitted)

    def test_model_override_and_arbitrary_extra_request_fields_are_rejected(self):
        with self.client() as client:
            self.assertEqual(client.post("/v1/plan", json={**self.request_data(), "model": "other"}).status_code, 422)
            self.assertEqual(self.calls, [])

    def test_detailed_mode_reserves_output_and_constrains_operation_and_citations(self):
        data = self.request_data()
        data["context"] = {"contextVersion": "phase4-detailed-v1", "operations": [
            {"candidateId": "c01", "requiredActions": ["record_baseline", "verify_policy", "send_bounded_read", "compare_observations", "collect_evidence"]}],
            "facts": [{"id": "e01", "kind": "snapshot"}]}
        with self.client() as client:
            result = client.post("/v1/plan", json=data)
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json()["generator"]["promptVersion"], "crucible-phase4-detailed-v6")
            self.assertEqual(hashlib.sha256(result.json()["modelOutput"].encode()).hexdigest(), result.json()["generator"]["responseHash"])
            self.assertIsInstance(json.loads(result.json()["modelOutput"])["tests"][0]["procedure"], dict)
            self.assertEqual(self.payload["options"]["num_predict"], 2200)
            props = self.payload["format"]["properties"]["tests"]["items"]["properties"]
            self.assertIn("procedure", props)
            self.assertEqual(props["candidateId"]["enum"], ["c01"])
            self.assertEqual(props["procedure"]["properties"]["record_baseline"]["properties"]["evidenceRefs"]["items"]["enum"], ["e01"])
            self.assertEqual([p["action"] for p in result.json()["proposal"]["tests"][0]["procedure"]], data["context"]["operations"][0]["requiredActions"])
        with self.client("large-prompt") as client:
            self.assertEqual(client.post("/v1/plan", json=data).status_code, 422)
        with self.client("missing-action") as client:
            self.assertEqual(client.post("/v1/plan", json=data).status_code, 502)

    def test_missing_model_is_not_replaced_by_a_fake_or_rule_based_plan(self):
        with self.client("missing") as client:
            result = client.post("/v1/plan", json=self.request_data())
            self.assertEqual(result.status_code, 503)
            self.assertEqual(result.json()["detail"]["code"], "MODEL_UNAVAILABLE")
            self.assertTrue(all(r.url.path == "/api/tags" for r in self.calls))

    def test_code_context_and_unknowns_reach_the_actual_provider_payload(self):
        data = self.request_data()
        data["context"].update({"codeContext": {"sourceId": "source-hash", "paths": [{"id": "native_control", "unresolved": ["Actor authorization"]}]}, "contextReduction": {"schemaVersion": 1}})
        with self.client() as client:
            result = client.post("/v1/plan", json=data)
            self.assertEqual(result.status_code, 200)
            prompt = self.payload["messages"][1]["content"]
            self.assertIn("source-hash", prompt)
            self.assertIn("Actor authorization", prompt)
            self.assertNotIn("tools", self.payload)

    def test_reduced_context_cannot_bypass_the_input_window_bound(self):
        data = self.request_data()
        data["context"].update({"contextReduction": {"schemaVersion": 1}, "oversized": "x" * 25000})
        with self.client() as client:
            self.assertEqual(client.post("/v1/plan", json=data).status_code, 413)
            self.assertEqual(self.calls, [])

    def test_actual_prompt_tokens_must_leave_the_reserved_response_capacity(self):
        with self.client("large-prompt") as client:
            response = client.post("/v1/plan", json=self.request_data())
            self.assertEqual(response.status_code, 422)
            self.assertEqual(response.json()["detail"]["code"], "MODEL_CONTEXT_TOO_LARGE")
        with self.client("calibrated-prompt") as client:
            response = client.post("/v1/plan", json=self.request_data())
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["generator"]["promptEvalCount"], 6851)

    def test_malformed_truncated_and_tool_call_outputs_are_rejected(self):
        for mode in ["malformed", "truncated", "tool"]:
            with self.subTest(mode=mode), self.client(mode) as client:
                self.assertEqual(client.post("/v1/plan", json=self.request_data()).status_code, 502)

    def test_timeouts_are_reported_without_a_plan(self):
        with self.client("timeout") as client:
            self.assertEqual(client.post("/v1/plan", json=self.request_data()).status_code, 504)

    def test_body_and_candidate_limits_are_enforced(self):
        with self.client() as client:
            data = self.request_data()
            data["context"]["candidates"] = []
            self.assertEqual(client.post("/v1/plan", json=data).status_code, 422)
            data = self.request_data()
            data["context"]["text"] = "x" * 160_000
            self.assertEqual(client.post("/v1/plan", json=data).status_code, 413)

    def test_remote_urls_and_cloud_models_are_not_accepted(self):
        for env in [{"CRUCIBLE_OLLAMA_URL": "https://outside.example"}, {"CRUCIBLE_PLANNER_MODEL": "model:cloud"}]:
            with patch.dict(os.environ, env), self.assertRaises(ValueError):
                create_app()

    def test_no_attack_execution_endpoint_exists(self):
        with self.client() as client:
            self.assertEqual(client.post("/v1/execute", json={}).status_code, 404)


if __name__ == "__main__":
    unittest.main()
