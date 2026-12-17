"""Cognito ID-token claims as the HTTP API JWT authorizer hands them to Lambda."""

from __future__ import annotations

import re

OPERATORS = "operators"

_SEPARATORS = re.compile(r"[\s,\"]+")


def claims(event: dict) -> dict:
    return event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims", {}) or {}


def groups(claims: dict) -> frozenset[str]:
    raw = claims.get("cognito:groups")
    if isinstance(raw, list):
        return frozenset(str(g) for g in raw)
    if not isinstance(raw, str):
        return frozenset()
    # The HTTP API JWT authorizer flattens array claims into one string: ["a","b"] arrives as "[a b]".
    return frozenset(g for g in _SEPARATORS.split(raw.strip().strip("[]")) if g)


def is_operator(claims: dict) -> bool:
    return bool(claims.get("sub")) and OPERATORS in groups(claims)


def operator_refusal(event: dict) -> tuple[int, str] | None:
    """None if the caller is a signed-in operator, else the status and error to return."""
    c = claims(event)
    if not c.get("sub"):
        return 401, "sign in required"
    if not is_operator(c):
        return 403, "operators only"
    return None


def operator_name(claims: dict) -> str:
    return claims.get("email") or claims["sub"]
