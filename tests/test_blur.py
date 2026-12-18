import io

import pytest

pytest.importorskip("PIL")

from PIL import Image, ImageStat

from blur import app

PHOTO_ID = "0123456789abcdef0123456789abcdef"
FACE = {"Left": 0.4, "Top": 0.3, "Width": 0.2, "Height": 0.3}
FACE_PX = (160, 90, 240, 180)


def pattern(size=(400, 300)) -> Image.Image:
    """Fine black-and-white stripes: detail that a real blur must destroy."""
    w, h = size
    img = Image.new("RGB", size)
    img.putdata([(255, 255, 255) if (x // 2 + y // 3) % 2 else (0, 0, 0) for y in range(h) for x in range(w)])
    return img


def jpeg(img: Image.Image, **kw) -> bytes:
    out = io.BytesIO()
    img.save(out, "JPEG", quality=95, **kw)
    return out.getvalue()


def tagged_jpeg(img: Image.Image, orientation=1) -> bytes:
    exif = Image.Exif()
    exif[0x0112] = orientation
    exif[0x010F] = "PhoneMaker"
    exif[0x8825] = {1: "N", 2: (28.0, 39.0, 36.0), 3: "E", 4: (77.0, 13.0, 37.0)}
    return jpeg(img, exif=exif, comment=b"taken at Old Delhi station")


def spread(img: Image.Image, box) -> float:
    return max(ImageStat.Stat(img.crop(box).convert("L")).stddev)


def test_face_and_margin_are_unrecognisable_and_the_rest_untouched():
    img = pattern()
    out = app.blur_faces(img, [FACE])
    margin = (125, 50, 155, 85)
    assert spread(img, FACE_PX) > 100
    assert spread(out, FACE_PX) < 0.1 * spread(img, FACE_PX)
    assert spread(out, margin) < 0.25 * spread(img, margin)
    far = (0, 0, 60, 40)
    assert out.crop(far).tobytes() == img.crop(far).tobytes()


def test_faces_at_the_edge_and_several_faces():
    img = pattern()
    edge = {"Left": -0.05, "Top": 0.8, "Width": 0.15, "Height": 0.3}
    out = app.blur_faces(img, [FACE, edge])
    assert spread(out, (0, 260, 30, 300)) < 0.25 * spread(img, (0, 260, 30, 300))
    assert spread(out, FACE_PX) < 0.1 * spread(img, FACE_PX)


def test_box_entirely_outside_the_image_is_ignored():
    img = pattern()
    out = app.blur_faces(img, [{"Left": 1.5, "Top": 0.2, "Width": 0.1, "Height": 0.1}])
    assert out.tobytes() == img.tobytes()


def test_normalise_rotates_upright_and_drops_all_metadata():
    data = tagged_jpeg(pattern((200, 100)), orientation=6)
    assert b"Exif" in data and b"Old Delhi" in data

    clean = app.encode(app.normalise(data))
    reopened = Image.open(io.BytesIO(clean))
    assert reopened.size == (100, 200)
    assert len(reopened.getexif()) == 0
    assert not {"exif", "comment", "icc_profile", "xmp"} & set(reopened.info)
    assert b"Exif" not in clean and b"Old Delhi" not in clean and b"PhoneMaker" not in clean


def test_normalise_caps_the_long_side():
    img = app.normalise(jpeg(Image.new("RGB", (5000, 2500), "gray")))
    assert max(img.size) <= app.MAX_SIDE


def test_normalise_refuses_non_jpeg():
    out = io.BytesIO()
    Image.new("RGB", (10, 10)).save(out, "PNG")
    with pytest.raises(ValueError):
        app.normalise(out.getvalue())


class Body:
    def __init__(self, data):
        self.data = data

    def read(self):
        return self.data


class FakeS3:
    def __init__(self, objects):
        self.objects = dict(objects)

    def get_object(self, Bucket, Key):
        return {"Body": Body(self.objects[Key])}

    def put_object(self, Bucket, Key, Body, ContentType):
        self.objects[Key] = Body

    def delete_object(self, Bucket, Key):
        self.objects.pop(Key, None)


class FakeRekognition:
    def __init__(self, boxes=(FACE,), error=None):
        self.boxes, self.error, self.seen = list(boxes), error, None

    def detect_faces(self, Image):
        self.seen = Image["Bytes"]
        if self.error:
            raise self.error
        return {"FaceDetails": [{"BoundingBox": b, "Confidence": 99.0} for b in self.boxes]}


INCOMING = f"incoming/{PHOTO_ID}.jpg"
BLURRED = f"blurred/{PHOTO_ID}.jpg"


def test_upload_is_blurred_stripped_and_original_deleted():
    s3, rekognition = FakeS3({INCOMING: tagged_jpeg(pattern())}), FakeRekognition()
    assert app.process(s3, rekognition, "bucket", INCOMING) is True
    assert set(s3.objects) == {BLURRED}
    out = Image.open(io.BytesIO(s3.objects[BLURRED]))
    assert len(out.getexif()) == 0 and b"Old Delhi" not in s3.objects[BLURRED]
    assert spread(out, FACE_PX) < 0.1 * spread(pattern(), FACE_PX)


def test_rekognition_sees_the_rotated_image_it_reports_boxes_for():
    s3, rekognition = FakeS3({INCOMING: tagged_jpeg(pattern((200, 100)), orientation=6)}), FakeRekognition()
    app.process(s3, rekognition, "bucket", INCOMING)
    assert Image.open(io.BytesIO(rekognition.seen)).size == (100, 200)
    assert Image.open(io.BytesIO(s3.objects[BLURRED])).size == (100, 200)


def test_detection_failure_publishes_nothing_and_deletes_original():
    s3 = FakeS3({INCOMING: jpeg(pattern())})
    assert app.process(s3, FakeRekognition(error=RuntimeError("throttled")), "bucket", INCOMING) is False
    assert s3.objects == {}


def test_blur_failure_publishes_nothing_and_deletes_original(monkeypatch):
    def broken(img, boxes):
        raise MemoryError

    monkeypatch.setattr(app, "blur_faces", broken)
    s3 = FakeS3({INCOMING: jpeg(pattern())})
    assert app.process(s3, FakeRekognition(), "bucket", INCOMING) is False
    assert s3.objects == {}


def test_not_a_jpeg_is_deleted_unpublished():
    out = io.BytesIO()
    pattern().save(out, "PNG")
    s3 = FakeS3({INCOMING: out.getvalue()})
    assert app.process(s3, FakeRekognition(), "bucket", INCOMING) is False
    assert s3.objects == {}


@pytest.mark.parametrize("key", ["incoming/../blurred/x.jpg", "incoming/abc.jpg", f"incoming/{PHOTO_ID.upper()}.jpg"])
def test_unexpected_keys_are_deleted_unpublished(key):
    s3 = FakeS3({key: jpeg(pattern())})
    assert app.process(s3, FakeRekognition(), "bucket", key) is False
    assert s3.objects == {}


def test_photo_with_no_faces_is_still_published():
    s3 = FakeS3({INCOMING: jpeg(pattern())})
    assert app.process(s3, FakeRekognition(boxes=()), "bucket", INCOMING) is True
    assert set(s3.objects) == {BLURRED}
