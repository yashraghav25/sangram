import pytest

from cases import app as cases_app
from common import auth
from intake import app as intake_app


def event(route, claims):
    return {"routeKey": route, "requestContext": {"authorizer": {"jwt": {"claims": claims}}}}


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("[operators]", {"operators"}),
        ("[operators volunteers]", {"operators", "volunteers"}),
        ('["operators","volunteers"]', {"operators", "volunteers"}),
        ("operators", {"operators"}),
        (["operators", "volunteers"], {"operators", "volunteers"}),
        ("[]", set()),
        (None, set()),
    ],
)
def test_groups_claim_in_every_form(raw, expected):
    assert auth.groups({"cognito:groups": raw}) == expected


@pytest.mark.parametrize(
    "claims,ok",
    [
        ({"sub": "u", "cognito:groups": "[operators]"}, True),
        ({"sub": "u", "cognito:groups": ["volunteers", "operators"]}, True),
        ({"sub": "u", "cognito:groups": "[volunteers]"}, False),
        ({"sub": "u", "cognito:groups": "[operators-old]"}, False),
        ({"sub": "u"}, False),
        ({"cognito:groups": "[operators]"}, False),
    ],
)
def test_is_operator(claims, ok):
    assert auth.is_operator(claims) is ok


def test_refusal_distinguishes_signed_out_from_not_operator():
    assert auth.operator_refusal({}) == (401, "sign in required")
    assert auth.operator_refusal(event("GET /cases", {"sub": "u"}))[0] == 403
    assert auth.operator_refusal(event("GET /cases", {"sub": "u", "cognito:groups": "[operators]"})) is None


def test_operator_name_prefers_email():
    assert auth.operator_name({"sub": "u", "email": "op@example.org"}) == "op@example.org"
    assert auth.operator_name({"sub": "u"}) == "u"


@pytest.mark.parametrize(
    "handler,route",
    [(intake_app.handler, "GET /hotspots"), (cases_app.handler, "GET /outbox"), (cases_app.handler, "GET /cases")],
)
def test_operator_routes_refuse_non_operators(handler, route):
    volunteer = {"sub": "v", "phone_number_verified": "true", "cognito:groups": "[volunteers]"}
    assert handler(event(route, volunteer), None)["statusCode"] == 403
    assert handler({"routeKey": route}, None)["statusCode"] == 401
