import { useRef, useState } from "react";
import { Bi, Button, Note, useLang } from "../../ui";
import { photo as copy } from "./copy";
import { type Photo, preparePhoto } from "./photo";

function CameraIcon() {
  return (
    <svg className="rp-camera" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M4 8h3.2l1.6-2.4h6.4L16.8 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

type Prep = "idle" | "preparing" | "unreadable";

export function PhotoField({
  photo,
  onPhoto,
  onPreparing,
}: {
  photo: Photo | null;
  onPhoto: (p: Photo | null) => void;
  onPreparing: (pending: Promise<Photo | null>) => void;
}) {
  const { t } = useLang();
  const input = useRef<HTMLInputElement>(null);
  const [prep, setPrep] = useState<Prep>("idle");

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setPrep("preparing");
    const pending = preparePhoto(file).catch(() => null);
    onPreparing(pending);
    const prepared = await pending;
    onPhoto(prepared);
    setPrep(prepared ? "idle" : "unreadable");
  };

  return (
    <div className="rp-photo">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          // Cleared so picking the same file again after removing it still fires.
          e.target.value = "";
        }}
      />
      {photo ? (
        <div className="rp-photo-chosen">
          <img src={photo.url} alt={t(copy.thumb)} className="rp-thumb" />
          <Bi text={copy.added} className="rp-photo-added" />
          <button type="button" className="rp-photo-remove" aria-label={t(copy.remove)} onClick={() => onPhoto(null)}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ) : (
        <Button
          className="rp-photo-add"
          busy={prep === "preparing"}
          disabled={prep === "preparing"}
          onClick={() => input.current?.click()}
        >
          <CameraIcon />
          <Bi text={prep === "preparing" ? copy.preparing : copy.add} />
        </Button>
      )}
      {prep === "unreadable" && !photo ? (
        <Note tone="danger" live>
          <Bi text={copy.unreadable} />
        </Note>
      ) : (
        <Bi as="p" text={copy.privacy} className="rp-photo-privacy" />
      )}
    </div>
  );
}
