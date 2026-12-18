"""Blurs every face in an uploaded photo of the spot before anyone can see it.

S3 invokes this for each new incoming/<photo_id>.jpg. The original is always
deleted. blurred/<photo_id>.jpg is written only when detection and blurring both
succeed, so a failure loses the photo instead of showing a face.
"""

from __future__ import annotations

import io
import logging
import math
import re
from urllib.parse import unquote_plus

from PIL import Image, ImageFilter, ImageOps

MAX_SIDE = 2048
QUALITY = 85
# Rekognition's box hugs the face; the margin (per side, as a share of the box)
# also covers hair, ears and jaw, which are identifying too.
MARGIN = 0.5
BLOCKS = 6
Image.MAX_IMAGE_PIXELS = 60_000_000

INCOMING = re.compile(r"incoming/([0-9a-f]{32})\.jpg")

logger = logging.getLogger()
logger.setLevel(logging.INFO)


def normalise(data: bytes) -> Image.Image:
    """Decodes the JPEG upright, at most MAX_SIDE, as a fresh image carrying no metadata."""
    img = Image.open(io.BytesIO(data))
    if img.format != "JPEG":
        raise ValueError(f"expected a JPEG, got {img.format}")
    img.draft("RGB", (MAX_SIDE, MAX_SIDE))
    # Rekognition reports boxes for the image as EXIF orientation shows it, so
    # rotate first and detect on exactly the pixels that get blurred.
    img = ImageOps.exif_transpose(img).convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    clean = Image.new("RGB", img.size)
    clean.paste(img)
    return clean


def encode(img: Image.Image) -> bytes:
    out = io.BytesIO()
    img.save(out, "JPEG", quality=QUALITY, optimize=True)
    return out.getvalue()


def face_boxes(rekognition, jpeg: bytes) -> list[dict]:
    return [f["BoundingBox"] for f in rekognition.detect_faces(Image={"Bytes": jpeg})["FaceDetails"]]


def blur_faces(img: Image.Image, boxes: list[dict]) -> Image.Image:
    out = img.copy()
    w, h = img.size
    for b in boxes:
        bw, bh = b["Width"] * w, b["Height"] * h
        left, top = b["Left"] * w - bw * MARGIN, b["Top"] * h - bh * MARGIN
        right, bottom = left + bw * (1 + 2 * MARGIN), top + bh * (1 + 2 * MARGIN)
        box = (max(0, math.floor(left)), max(0, math.floor(top)), min(w, math.ceil(right)), min(h, math.ceil(bottom)))
        if box[2] <= box[0] or box[3] <= box[1]:
            continue
        region = out.crop(box)
        rw, rh = region.size
        coarse = region.resize((BLOCKS, max(1, round(BLOCKS * rh / rw))), Image.Resampling.BOX)
        region = coarse.resize((rw, rh), Image.Resampling.NEAREST).filter(ImageFilter.GaussianBlur(max(rw, rh) / 20))
        out.paste(region, box)
    return out


def process(s3, rekognition, bucket: str, key: str) -> bool:
    """True if a blurred copy was written."""
    match = INCOMING.fullmatch(key)
    try:
        if match is None:
            logger.warning("ignoring unexpected key %s", key)
            return False
        data = s3.get_object(Bucket=bucket, Key=key)["Body"].read()
        img = normalise(data)
        boxes = face_boxes(rekognition, encode(img))
        s3.put_object(
            Bucket=bucket,
            Key=f"blurred/{match[1]}.jpg",
            Body=encode(blur_faces(img, boxes)),
            ContentType="image/jpeg",
        )
        logger.info("blurred %s: %d faces", match[1], len(boxes))
        return True
    except Exception:
        logger.exception("photo %s not published", key)
        return False
    finally:
        s3.delete_object(Bucket=bucket, Key=key)


def handler(event, context):
    import boto3

    s3, rekognition = boto3.client("s3"), boto3.client("rekognition")
    for record in event["Records"]:
        process(s3, rekognition, record["s3"]["bucket"]["name"], unquote_plus(record["s3"]["object"]["key"]))
