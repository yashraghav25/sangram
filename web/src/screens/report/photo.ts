import { api } from "../../api/client";

export type Photo = { blob: Blob; url: string };

const MAX_SIDE = 1280;

// Drawing the photo onto a canvas and re-encoding it drops the EXIF block,
// including the GPS position a phone camera stamps into every picture.
export async function preparePhoto(file: File): Promise<Photo> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    // Not img.decode(): Chrome holds that promise until the page renders, so
    // it can stall while the tab is in the background.
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = src;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2D canvas");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    if (!blob) throw new Error("Could not encode the photo");
    return { blob, url: URL.createObjectURL(blob) };
  } finally {
    URL.revokeObjectURL(src);
  }
}

export async function uploadPhoto(blob: Blob, signal: AbortSignal): Promise<string> {
  const { photo_id, upload } = await api.photoUpload();
  const form = new FormData();
  for (const [name, value] of Object.entries(upload.fields)) form.append(name, value);
  // S3 ignores every field that comes after the file, so the file goes last.
  form.append("file", blob, "spot.jpg");
  const res = await fetch(upload.url, { method: "POST", body: form, signal });
  if (!res.ok) throw new Error(`Photo upload failed (${res.status})`);
  return photo_id;
}
