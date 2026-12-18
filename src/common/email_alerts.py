"""Case offers emailed to volunteers through one SNS topic.

Each volunteer's email subscription carries a filter policy on their Cognito
sub, so a message published with that sub reaches only them.
"""

from __future__ import annotations

import json
import logging
import os

OFF, PENDING, ON = "off", "pending_confirmation", "on"
SUBJECT = "Sangram: someone near you needs help tonight"


UNAVAILABLE = "Email alerts aren't available on this deployment yet, so email offers can't be turned on."


def from_env() -> Alerts | None:
    """None when the stack was deployed without the offers topic (EmailOffers=disabled)."""
    return Alerts() if os.environ.get("VOLUNTEER_OFFERS_TOPIC") else None


class Alerts:
    def __init__(self, topic_arn: str | None = None, sns=None):
        if sns is None:
            import boto3

            sns = boto3.client("sns")
        self.topic_arn = topic_arn or os.environ["VOLUNTEER_OFFERS_TOPIC"]
        self.sns = sns

    def subscribe(self, email: str, volunteer_id: str) -> str:
        return self.sns.subscribe(
            TopicArn=self.topic_arn,
            Protocol="email",
            Endpoint=email,
            Attributes={"FilterPolicy": json.dumps({"volunteer_id": [volunteer_id]})},
            ReturnSubscriptionArn=True,
        )["SubscriptionArn"]

    def unsubscribe(self, arn: str) -> None:
        try:
            self.sns.unsubscribe(SubscriptionArn=arn)
        except self.sns.exceptions.NotFoundException:
            pass

    def state(self, arn: str) -> str:
        """ON once the volunteer clicked AWS's confirmation link; OFF if they unsubscribed or never confirmed in time."""
        try:
            attrs = self.sns.get_subscription_attributes(SubscriptionArn=arn)["Attributes"]
        except self.sns.exceptions.NotFoundException:
            return OFF
        return PENDING if attrs.get("PendingConfirmation") == "true" else ON

    def publish(self, volunteer_id: str, message: str) -> bool:
        try:
            self.sns.publish(
                TopicArn=self.topic_arn,
                Subject=SUBJECT,
                Message=message,
                MessageAttributes={"volunteer_id": {"DataType": "String", "StringValue": volunteer_id}},
            )
            return True
        except Exception:
            logging.getLogger().exception("offer email to %s not sent", volunteer_id)
            return False
