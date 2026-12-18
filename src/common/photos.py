"""Photos of the spot: uploaded straight to S3, faces blurred by src/blur before anyone can see them."""

from __future__ import annotations

import os
import re
import uuid

MAX_BYTES = 5 * 1024 * 1024
UPLOAD_SECONDS = 300
VIEW_SECONDS = 600
PHOTO_ID = re.compile(r"[0-9a-f]{32}")


def incoming_key(photo_id: str) -> str:
    return f"incoming/{photo_id}.jpg"


def blurred_key(photo_id: str) -> str:
    return f"blurred/{photo_id}.jpg"


def valid_id(value) -> bool:
    return isinstance(value, str) and PHOTO_ID.fullmatch(value) is not None


UNAVAILABLE = "Photos aren't available on this deployment yet."


def from_env() -> Photos | None:
    """None when the stack was deployed without the photo bucket (Photos=disabled)."""
    return Photos() if os.environ.get("PHOTOS_BUCKET") else None


class Photos:
    def __init__(self, bucket: str | None = None, s3=None):
        self.bucket = bucket or os.environ["PHOTOS_BUCKET"]
        self.s3 = s3 or _client()

    def new_upload(self) -> dict:
        photo_id = uuid.uuid4().hex
        upload = self.s3.generate_presigned_post(
            Bucket=self.bucket,
            Key=incoming_key(photo_id),
            Fields={"Content-Type": "image/jpeg"},
            Conditions=[{"Content-Type": "image/jpeg"}, ["content-length-range", 1, MAX_BYTES]],
            ExpiresIn=UPLOAD_SECONDS,
        )
        return {"photo_id": photo_id, "upload": {"url": upload["url"], "fields": upload["fields"]}}

    def blurred_url(self, photo_id: str | None) -> str | None:
        """A short-lived link to the blurred photo, or None if there is none (yet)."""
        if not valid_id(photo_id):
            return None
        key = blurred_key(photo_id)
        try:
            self.s3.head_object(Bucket=self.bucket, Key=key)
        except self.s3.exceptions.ClientError:
            return None
        return self.s3.generate_presigned_url(
            "get_object", Params={"Bucket": self.bucket, "Key": key}, ExpiresIn=VIEW_SECONDS
        )


def _client():
    import boto3
    from botocore.config import Config

    region = os.environ.get("AWS_REGION", "ap-southeast-2")
    # Presigned URLs on the global endpoint redirect for a new bucket outside
    # us-east-1, which breaks a browser POST, so sign for the regional one.
    return boto3.client(
        "s3",
        region_name=region,
        endpoint_url=f"https://s3.{region}.amazonaws.com",
        config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}),
    )
