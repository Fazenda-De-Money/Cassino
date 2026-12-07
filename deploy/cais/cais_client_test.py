#!/usr/bin/env python3
import importlib.util
import os
import pathlib
import stat
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent


def load_mod(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


BRIDGE = load_mod("cais_mcp_bridge", "cais-mcp-bridge.py")
CLIENT = load_mod("cais_client", "cais-client.py")


class CaisBridgeAndClientTests(unittest.TestCase):
    def test_token_file_rejects_open_permissions(self):
        with tempfile.TemporaryDirectory() as td:
            tf = pathlib.Path(td) / "cais.token"
            tf.write_text("dummy_token_value\n", encoding="utf-8")
            os.chmod(tf, 0o644)
            prev_file = os.environ.get("CAIS_TOKEN_FILE")
            prev_env = os.environ.pop("CAIS_API_TOKEN", None)
            os.environ["CAIS_TOKEN_FILE"] = str(tf)
            try:
                with self.assertRaises(RuntimeError):
                    BRIDGE.load_token()
                os.chmod(tf, 0o600)
                self.assertEqual(BRIDGE.load_token(), "dummy_token_value")
            finally:
                if prev_env is not None:
                    os.environ["CAIS_API_TOKEN"] = prev_env
                if prev_file is not None:
                    os.environ["CAIS_TOKEN_FILE"] = prev_file
                else:
                    os.environ.pop("CAIS_TOKEN_FILE", None)

    def test_mcp_guardrail_blocks_mutations_and_wire(self):
        self.assertEqual(BRIDGE.check_tool_policy("list_apps", True, False), (True, ""))
        self.assertEqual(BRIDGE.check_tool_policy("list_databases", True, False), (True, ""))
        ok_mut, _ = BRIDGE.check_tool_policy("create_database", True, False)
        self.assertFalse(ok_mut)
        ok_wire, _ = BRIDGE.check_tool_policy("connect_database", False, False)
        self.assertFalse(ok_wire)

    def test_redact_masks_secrets_and_token_preserves_metadata(self):
        tok = "cais_tk_synth_test_secret_123"
        payload = {
            "api_token": tok,
            "env_keys": ["DATABASE_URL", "APP_SECRET"],
            "nested": {"password": "abc", "note": f"err with {tok}"},
        }
        red = CLIENT.redact_value(payload, tok)
        self.assertEqual(red["api_token"], "[REDACTED]")
        self.assertEqual(red["env_keys"], ["DATABASE_URL", "APP_SECRET"])
        self.assertEqual(red["nested"]["password"], "[REDACTED]")
        self.assertNotIn(tok, red["nested"]["note"])

    def test_gates_review_stops_when_any_gate_fails(self):
        base = {
            "auth_ok": True,
            "cais_compat": True,
            "mcp_ok": True,
            "rest_ok": True,
            "t1_pkg_ok": True,
            "sdk_ok": True,
            "hist_clean": True,
            "docker_ok": True,
            "rls_ok": True,
            "cf_access_configured": True,
            "license_ok": True,
        }
        self.assertEqual(CLIENT.evaluate_gates(base)["verdict"], "READY")
        for key in ("sdk_ok", "hist_clean", "docker_ok", "cf_access_configured", "license_ok"):
            broken = dict(base)
            broken[key] = False
            self.assertEqual(CLIENT.evaluate_gates(broken)["verdict"], "STOP_REMOTE_MUTATIONS")


if __name__ == "__main__":
    unittest.main()
