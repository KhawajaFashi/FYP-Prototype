import json
import os
import unittest
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient
from app import create_app, plan_schema


class PlannerTests(unittest.TestCase):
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

    def test_model_override_and_arbitrary_extra_request_fields_are_rejected(self):
        with self.client() as client:
            self.assertEqual(client.post("/v1/plan", json={**self.request_data(), "model": "other"}).status_code, 422)
            self.assertEqual(self.calls, [])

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
