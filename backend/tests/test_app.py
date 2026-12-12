import os
import tempfile
import unittest
from unittest.mock import patch

from backend.app import create_app


class DarajaSandboxTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.app = create_app(
            {
                "TESTING": True,
                "DATABASE_PATH": os.path.join(self.temp_dir.name, "payments.sqlite3"),
                "DARAJA_CONSUMER_KEY": "sandbox-key",
                "DARAJA_CONSUMER_SECRET": "sandbox-secret",
                "DARAJA_SHORTCODE": "174379",
                "DARAJA_PASSKEY": "sandbox-passkey",
                "DARAJA_TEST_MSISDN": "254712345678",
                "DARAJA_TRANSACTION_TYPE": "CustomerPayBillOnline",
                "DARAJA_CALLBACK_BASE_URL": "https://payments.example.test",
                "DARAJA_ACCOUNT_REFERENCE": "Loggy3",
                "ALLOWED_ORIGINS": "https://massive25.github.io",
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_sandbox_health_does_not_expose_credentials(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json, {"status": "ok", "mode": "daraja-sandbox"})
        self.assertNotIn(b"sandbox-secret", response.data)

    @patch(
        "backend.app._submit_stk_push",
        return_value={
            "ResponseCode": "0",
            "CheckoutRequestID": "ws_CO_test_123",
            "MerchantRequestID": "merchant_test_123",
            "CustomerMessage": "Prompt sent",
        },
    )
    def test_stk_push_uses_test_phone_and_returns_pending_payment(self, submit):
        response = self.client.post(
            "/api/payments/stk-push",
            json={
                "phone": "0712345678",
                "amount": "25",
                "reference": "Invoice1",
                "description": "Test payment",
            },
            headers={"Origin": "https://massive25.github.io"},
        )
        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.json["payment"]["status"], "pending")
        self.assertEqual(response.json["payment"]["phone_last4"], "5678")
        self.assertEqual(
            response.headers["Access-Control-Allow-Origin"],
            "https://massive25.github.io",
        )
        payload = submit.call_args.args[1]
        self.assertEqual(payload["TransactionType"], "CustomerPayBillOnline")
        self.assertEqual(payload["PartyA"], "254712345678")
        self.assertNotIn("sandbox-secret", response.get_data(as_text=True))

    def test_rejects_non_test_phone_and_non_integer_amount(self):
        for data, expected in (
            ({"phone": "254700000000", "amount": 20}, 400),
            ({"phone": "254712345678", "amount": 20.5}, 400),
        ):
            response = self.client.post("/api/payments/stk-push", json=data)
            self.assertEqual(response.status_code, expected)

    def test_rejects_unapproved_browser_origin(self):
        response = self.client.post(
            "/api/payments/stk-push",
            json={"phone": "254712345678", "amount": 20},
            headers={"Origin": "https://attacker.example"},
        )
        self.assertEqual(response.status_code, 403)

    @patch(
        "backend.app._submit_stk_push",
        return_value={
            "ResponseCode": "0",
            "CheckoutRequestID": "ws_CO_test_456",
            "MerchantRequestID": "merchant_test_456",
        },
    )
    def test_callback_marks_payment_paid_only_for_matching_request(self, _submit):
        created = self.client.post(
            "/api/payments/stk-push",
            json={"phone": "254712345678", "amount": 50},
        ).json["payment"]
        callback_token = self._callback_token_for(created["id"])
        callback = {
            "Body": {
                "stkCallback": {
                    "CheckoutRequestID": "ws_CO_test_456",
                    "ResultCode": 0,
                    "ResultDesc": "The service request is processed successfully.",
                    "CallbackMetadata": {
                        "Item": [
                            {"Name": "MpesaReceiptNumber", "Value": "QAB123XYZ"},
                            {"Name": "Amount", "Value": 50},
                        ]
                    },
                }
            }
        }
        wrong_callback = {
            "Body": {
                "stkCallback": {
                    **callback["Body"]["stkCallback"],
                    "CheckoutRequestID": "ws_CO_wrong",
                }
            }
        }
        mismatch = self.client.post(
            f"/api/daraja/callback/{callback_token}", json=wrong_callback
        )
        self.assertEqual(mismatch.status_code, 404)
        self.assertEqual(
            self.client.get(f"/api/payments/{created['id']}").json["payment"]["status"],
            "pending",
        )
        response = self.client.post(
            f"/api/daraja/callback/{callback_token}", json=callback
        )
        self.assertEqual(response.status_code, 200)
        status = self.client.get(f"/api/payments/{created['id']}")
        self.assertEqual(status.json["payment"]["status"], "paid")
        self.assertEqual(status.json["payment"]["receipt_number"], "QAB123XYZ")

    def _callback_token_for(self, payment_id):
        import sqlite3

        with sqlite3.connect(self.app.config["DATABASE_PATH"]) as connection:
            row = connection.execute(
                "SELECT callback_token FROM payments WHERE id = ?", (payment_id,)
            ).fetchone()
        return row[0]


if __name__ == "__main__":
    unittest.main()
