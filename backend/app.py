import base64
import json
import os
import re
import secrets
import sqlite3
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections import defaultdict, deque
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation

from flask import Flask, jsonify, request


SANDBOX_URL = "https://sandbox.safaricom.co.ke"
DEFAULT_ORIGIN = "https://massive25.github.io"
MAX_AMOUNT_KES = 10000
EAT = timezone(timedelta(hours=3))
RATE_WINDOW_SECONDS = 60
RATE_LIMIT = 5

_token_lock = threading.Lock()
_cached_token = None
_token_expires_at = 0
_rate_lock = threading.Lock()
_requests_by_ip = defaultdict(deque)


class DarajaError(Exception):
    pass


def _read_json_response(response):
    try:
        data = json.loads(response.read().decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise DarajaError("Daraja returned an invalid response.") from error
    if not isinstance(data, dict):
        raise DarajaError("Daraja returned an invalid response.")
    return data


def _post_json(url, payload, headers):
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={**headers, "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            return _read_json_response(response)
    except urllib.error.HTTPError as error:
        raise DarajaError("Daraja rejected the request. Check the sandbox configuration.") from error
    except urllib.error.URLError as error:
        raise DarajaError("Could not reach Daraja sandbox.") from error


def _get_access_token(config):
    global _cached_token, _token_expires_at
    with _token_lock:
        if _cached_token and time.time() < _token_expires_at:
            return _cached_token

        credentials = f"{config['DARAJA_CONSUMER_KEY']}:{config['DARAJA_CONSUMER_SECRET']}"
        authorization = base64.b64encode(credentials.encode("utf-8")).decode("ascii")
        url = f"{SANDBOX_URL}/oauth/v1/generate?grant_type=client_credentials"
        req = urllib.request.Request(url, headers={"Authorization": f"Basic {authorization}"})
        try:
            with urllib.request.urlopen(req, timeout=20) as response:
                token_data = _read_json_response(response)
        except urllib.error.HTTPError as error:
            raise DarajaError("Daraja sandbox authentication failed. Check the sandbox keys.") from error
        except urllib.error.URLError as error:
            raise DarajaError("Could not reach Daraja sandbox.") from error

        token = token_data.get("access_token")
        if not isinstance(token, str) or not token:
            raise DarajaError("Daraja did not return an access token.")
        try:
            expires_in = int(token_data.get("expires_in", 3600))
        except (TypeError, ValueError):
            expires_in = 3600
        _cached_token = token
        _token_expires_at = time.time() + max(0, expires_in - 60)
        return token


def _submit_stk_push(config, payload):
    token = _get_access_token(config)
    response = _post_json(
        f"{SANDBOX_URL}/mpesa/stkpush/v1/processrequest",
        payload,
        {"Authorization": f"Bearer {token}"},
    )
    if str(response.get("ResponseCode")) != "0":
        raise DarajaError("Daraja did not accept the STK Push request.")
    if not response.get("CheckoutRequestID") or not response.get("MerchantRequestID"):
        raise DarajaError("Daraja returned an incomplete STK Push response.")
    return response


def _normalize_phone(value):
    phone = re.sub(r"[\s()-]", "", str(value or ""))
    if phone.startswith("+"):
        phone = phone[1:]
    if phone.startswith("0") and len(phone) == 10:
        phone = "254" + phone[1:]
    if not re.fullmatch(r"254[17]\d{8}", phone):
        raise ValueError("Enter a valid Kenyan mobile number.")
    return phone


def _amount_in_kes(value):
    if isinstance(value, bool):
        raise ValueError("Enter a whole-number amount in KES.")
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, ValueError):
        raise ValueError("Enter a whole-number amount in KES.") from None
    if not amount.is_finite() or amount != amount.to_integral_value():
        raise ValueError("Enter a whole-number amount in KES.")
    result = int(amount)
    if result < 1 or result > MAX_AMOUNT_KES:
        raise ValueError(f"Sandbox payments must be between KES 1 and KES {MAX_AMOUNT_KES}.")
    return result


def _callback_metadata(callback):
    metadata = callback.get("CallbackMetadata") or {}
    items = metadata.get("Item") or []
    if not isinstance(items, list):
        return {}
    return {
        item.get("Name"): item.get("Value")
        for item in items
        if isinstance(item, dict) and isinstance(item.get("Name"), str)
    }


def _configured(config):
    required = (
        "DARAJA_CONSUMER_KEY",
        "DARAJA_CONSUMER_SECRET",
        "DARAJA_SHORTCODE",
        "DARAJA_PASSKEY",
        "DARAJA_TEST_MSISDN",
        "DARAJA_CALLBACK_BASE_URL",
    )
    return all(str(config.get(key, "")).strip() for key in required)


def create_app(test_config=None):
    app = Flask(__name__)
    app.config.from_mapping(
        DARAJA_CONSUMER_KEY=os.getenv("DARAJA_CONSUMER_KEY", ""),
        DARAJA_CONSUMER_SECRET=os.getenv("DARAJA_CONSUMER_SECRET", ""),
        DARAJA_SHORTCODE=os.getenv("DARAJA_SHORTCODE", ""),
        DARAJA_PASSKEY=os.getenv("DARAJA_PASSKEY", ""),
        DARAJA_TEST_MSISDN=os.getenv("DARAJA_TEST_MSISDN", ""),
        DARAJA_TRANSACTION_TYPE=os.getenv(
            "DARAJA_TRANSACTION_TYPE", "CustomerPayBillOnline"
        ),
        DARAJA_CALLBACK_BASE_URL=os.getenv("DARAJA_CALLBACK_BASE_URL", ""),
        DARAJA_ACCOUNT_REFERENCE=os.getenv("DARAJA_ACCOUNT_REFERENCE", "Loggy3"),
        ALLOWED_ORIGINS=os.getenv("ALLOWED_ORIGINS", DEFAULT_ORIGIN),
        DATABASE_PATH=os.getenv(
            "DATABASE_PATH",
            os.path.join(os.path.dirname(__file__), "payments.sqlite3"),
        ),
    )
    if test_config:
        app.config.update(test_config)

    allowed_origins = {
        origin.strip().rstrip("/")
        for origin in str(app.config["ALLOWED_ORIGINS"]).split(",")
        if origin.strip()
    }
    db_path = app.config["DATABASE_PATH"]
    os.makedirs(os.path.dirname(os.path.abspath(db_path)), exist_ok=True)
    with sqlite3.connect(db_path) as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS payments (
                id TEXT PRIMARY KEY,
                callback_token TEXT NOT NULL UNIQUE,
                status TEXT NOT NULL,
                amount INTEGER NOT NULL,
                phone_last4 TEXT NOT NULL,
                account_reference TEXT NOT NULL,
                checkout_request_id TEXT UNIQUE,
                merchant_request_id TEXT,
                receipt_number TEXT,
                result_code INTEGER,
                result_description TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

    @contextmanager
    def database():
        connection = sqlite3.connect(db_path)
        connection.row_factory = sqlite3.Row
        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def payment_json(row):
        return {
            "id": row["id"],
            "status": row["status"],
            "amount": row["amount"],
            "phone_last4": row["phone_last4"],
            "account_reference": row["account_reference"],
            "receipt_number": row["receipt_number"],
            "result_description": row["result_description"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    @app.after_request
    def add_cors_headers(response):
        origin = request.headers.get("Origin", "").rstrip("/")
        if origin in allowed_origins:
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
            response.headers["Access-Control-Allow-Headers"] = "Content-Type"
            response.headers["Access-Control-Max-Age"] = "600"
            response.headers["Vary"] = "Origin"
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.before_request
    def restrict_origins_and_rate():
        if request.method == "OPTIONS":
            return ("", 204)

        origin = request.headers.get("Origin")
        if origin and origin.rstrip("/") not in allowed_origins:
            return jsonify(error="This website is not allowed to use the payment service."), 403

        if request.path.startswith("/api/payments") and request.method == "POST":
            now = time.monotonic()
            client_ip = request.remote_addr or "unknown"
            with _rate_lock:
                attempts = _requests_by_ip[client_ip]
                while attempts and now - attempts[0] > RATE_WINDOW_SECONDS:
                    attempts.popleft()
                if len(attempts) >= RATE_LIMIT:
                    return jsonify(error="Too many payment attempts. Try again shortly."), 429
                attempts.append(now)
        return None

    @app.get("/health")
    def health():
        return jsonify(status="ok", mode="daraja-sandbox")

    @app.post("/api/payments/stk-push")
    def create_stk_push():
        if not _configured(app.config):
            return jsonify(error="The Daraja sandbox backend is not configured yet."), 503

        transaction_type = app.config["DARAJA_TRANSACTION_TYPE"]
        if transaction_type not in ("CustomerPayBillOnline", "CustomerBuyGoodsOnline"):
            return jsonify(error="Configure a supported PayBill or Till transaction type."), 503

        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return jsonify(error="Send payment details as JSON."), 400
        try:
            phone = _normalize_phone(body.get("phone"))
            test_phone = _normalize_phone(app.config["DARAJA_TEST_MSISDN"])
            amount = _amount_in_kes(body.get("amount"))
        except ValueError as error:
            return jsonify(error=str(error)), 400
        if phone != test_phone:
            return jsonify(error="Sandbox requests are restricted to the configured test phone."), 400

        reference = str(body.get("reference") or app.config["DARAJA_ACCOUNT_REFERENCE"]).strip()
        if not re.fullmatch(r"[A-Za-z0-9]{1,12}", reference):
            return jsonify(error="The account reference must be 1–12 letters or numbers."), 400
        description = str(body.get("description") or "Loggy3 payment").strip()
        if not description or len(description) > 20:
            return jsonify(error="The payment description must be 1–20 characters."), 400

        callback_base = str(app.config["DARAJA_CALLBACK_BASE_URL"]).rstrip("/")
        parsed_callback = urllib.parse.urlparse(callback_base)
        if parsed_callback.scheme != "https" or not parsed_callback.netloc:
            return jsonify(error="Configure a public HTTPS callback URL for the sandbox."), 503

        payment_id = uuid.uuid4().hex
        callback_token = secrets.token_urlsafe(32)
        timestamp = datetime.now(EAT).strftime("%Y%m%d%H%M%S")
        password = base64.b64encode(
            (
                f"{app.config['DARAJA_SHORTCODE']}"
                f"{app.config['DARAJA_PASSKEY']}{timestamp}"
            ).encode("utf-8")
        ).decode("ascii")
        callback_url = f"{callback_base}/api/daraja/callback/{callback_token}"
        now = datetime.now(EAT).isoformat()
        with database() as connection:
            connection.execute(
                """
                INSERT INTO payments
                    (id, callback_token, status, amount, phone_last4,
                     account_reference, created_at, updated_at)
                VALUES (?, ?, 'submitting', ?, ?, ?, ?, ?)
                """,
                (payment_id, callback_token, amount, phone[-4:], reference, now, now),
            )

        stk_payload = {
            "BusinessShortCode": app.config["DARAJA_SHORTCODE"],
            "Password": password,
            "Timestamp": timestamp,
            "TransactionType": transaction_type,
            "Amount": amount,
            "PartyA": phone,
            "PartyB": app.config["DARAJA_SHORTCODE"],
            "PhoneNumber": phone,
            "CallBackURL": callback_url,
            "AccountReference": reference,
            "TransactionDesc": description,
        }
        try:
            provider_response = _submit_stk_push(app.config, stk_payload)
        except DarajaError as error:
            with database() as connection:
                connection.execute(
                    """
                    UPDATE payments SET status = 'failed', result_description = ?,
                        updated_at = ? WHERE id = ?
                    """,
                    (str(error), datetime.now(EAT).isoformat(), payment_id),
                )
            return jsonify(error=str(error)), 502

        now = datetime.now(EAT).isoformat()
        with database() as connection:
            connection.execute(
                """
                UPDATE payments SET status = 'pending', checkout_request_id = ?,
                    merchant_request_id = ?, updated_at = ? WHERE id = ?
                """,
                (
                    provider_response["CheckoutRequestID"],
                    provider_response["MerchantRequestID"],
                    now,
                    payment_id,
                ),
            )
            row = connection.execute(
                "SELECT * FROM payments WHERE id = ?", (payment_id,)
            ).fetchone()
        return jsonify(
            payment=payment_json(row),
            customer_message=provider_response.get(
                "CustomerMessage", "Check the test phone for an STK prompt."
            ),
        ), 202

    @app.get("/api/payments/<payment_id>")
    def get_payment(payment_id):
        if not re.fullmatch(r"[a-f0-9]{32}", payment_id):
            return jsonify(error="Payment not found."), 404
        with database() as connection:
            row = connection.execute(
                "SELECT * FROM payments WHERE id = ?", (payment_id,)
            ).fetchone()
        if row is None:
            return jsonify(error="Payment not found."), 404
        return jsonify(payment=payment_json(row))

    @app.post("/api/daraja/callback/<callback_token>")
    def daraja_callback(callback_token):
        body = request.get_json(silent=True)
        callback = (
            body.get("Body", {}).get("stkCallback")
            if isinstance(body, dict) and isinstance(body.get("Body"), dict)
            else None
        )
        if not isinstance(callback, dict):
            return jsonify(ResultCode=1, ResultDesc="Invalid callback."), 400

        checkout_id = callback.get("CheckoutRequestID")
        with database() as connection:
            row = connection.execute(
                "SELECT * FROM payments WHERE callback_token = ?",
                (callback_token,),
            ).fetchone()
            if row is None or not checkout_id or row["checkout_request_id"] != checkout_id:
                return jsonify(ResultCode=1, ResultDesc="Payment not found."), 404

            try:
                result_code = int(callback.get("ResultCode"))
            except (TypeError, ValueError):
                return jsonify(ResultCode=1, ResultDesc="Invalid result code."), 400

            metadata = _callback_metadata(callback)
            status = "paid" if result_code == 0 else "failed"
            receipt = metadata.get("MpesaReceiptNumber") if status == "paid" else None
            result_description = str(callback.get("ResultDesc") or "")[:200]
            connection.execute(
                """
                UPDATE payments
                SET status = ?, receipt_number = ?, result_code = ?,
                    result_description = ?, updated_at = ?
                WHERE id = ? AND status = 'pending'
                """,
                (
                    status,
                    str(receipt)[:32] if receipt else None,
                    result_code,
                    result_description,
                    datetime.now(EAT).isoformat(),
                    row["id"],
                ),
            )
        return jsonify(ResultCode=0, ResultDesc="Accepted")

    return app


app = create_app()


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8080"))
    app.run(host="0.0.0.0", port=port, debug=False)
