"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/overlay";

const center = { zoom: 1, x: 50, y: 50 };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const formats = ["image/jpeg", "image/png", "image/webp"];

export function ProfilePhotoEditor({ name, avatar, avatarPath, large = false }: {
  name: string;
  avatar: string | null;
  avatarPath?: string | null;
  large?: boolean;
}) {
  const router = useRouter();
  const [photo, setPhoto] = useState({ url: avatar, path: avatarPath });
  const [open, setOpen] = useState(false);
  const [replacement, setReplacement] = useState<string | null>(null);
  const [crop, setCrop] = useState(center);
  const [loaded, setLoaded] = useState<{ source: string; image: HTMLImageElement } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; crop: typeof center } | null>(null);
  const source = replacement ?? photo.url;
  const image = source && loaded?.source === source ? loaded.image : null;
  const shortest = image ? Math.min(image.naturalWidth, image.naturalHeight) : 1;
  const width = image ? image.naturalWidth / shortest * crop.zoom : 1;
  const height = image ? image.naturalHeight / shortest * crop.zoom : 1;
  const left = (1 - width) * crop.x / 100;
  const top = (1 - height) * crop.y / 100;

  useEffect(() => {
    if (replacement) return () => URL.revokeObjectURL(replacement);
  }, [replacement]);

  function close() {
    if (pending.current) return;
    drag.current = null;
    setOpen(false);
    setReplacement(null);
    setLoaded(null);
    setCrop(center);
    setError("");
  }

  function selectPhoto(file: File | undefined) {
    if (!file) return;
    if (!formats.includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
      setError("Choose a JPG, PNG or WebP image up to 2 MB.");
      return;
    }
    setReplacement(URL.createObjectURL(file));
    setLoaded(null);
    setCrop(center);
    setError("");
  }

  async function save(remove = false) {
    if (pending.current || (remove ? !photo.path : !image)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      let response: Response;
      if (remove) {
        response = await fetch("/api/v1/profile/avatar", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: photo.path }),
        });
      } else {
        if (!image) return;
        const canvas = document.createElement("canvas");
        const size = 512;
        canvas.width = canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not prepare the photo.");
        context.drawImage(image, left * size, top * size, width * size, height * size);
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
        if (!blob) throw new Error("Could not prepare the photo.");
        const body = new FormData();
        body.set("avatar", blob, "profile-photo.png");
        response = await fetch("/api/v1/profile/avatar", { method: "POST", body });
      }
      const result = await response.json() as { ok?: boolean; signedUrl?: string; path?: string; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error || "Could not update the photo.");
      setPhoto({ url: remove ? null : result.signedUrl ?? null, path: remove ? null : result.path });
      setNotice(remove ? "Profile photo removed." : "Profile photo updated.");
      pending.current = false;
      close();
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the photo.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    <button id="profile-photo" className="profile-photo-trigger" type="button"
      aria-label="Edit profile photo" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => { setNotice(""); setOpen(true); }}>
      <Avatar name={name} src={photo.url} size={large ? 128 : 64}
        className={large ? "student-profile-avatar" : "profile-v3__avatar"} firstInitialOnly />
      <span className="profile-photo-pencil"><Icon name="pencil" size={16} /></span>
    </button>
    <span className="sr-only" role="status">{notice}</span>
    <Modal open={open} onClose={close} title="Profile photo">
      <div className="profile-photo-editor">
        {source ? <div className="profile-photo-crop" data-draggable={!!image && !busy}
          role="group" aria-label="Photo crop. Use arrow keys to reposition." tabIndex={image && !busy ? 0 : -1}
          onPointerDown={event => {
            if (!image || busy || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, crop };
          }}
          onPointerMove={event => {
            const start = drag.current;
            if (!start || start.id !== event.pointerId || busy) return;
            const size = event.currentTarget.getBoundingClientRect().width;
            setCrop({
              zoom: start.crop.zoom,
              x: width > 1 ? clamp(start.crop.x - (event.clientX - start.x) / (size * (width - 1)) * 100, 0, 100) : start.crop.x,
              y: height > 1 ? clamp(start.crop.y - (event.clientY - start.y) / (size * (height - 1)) * 100, 0, 100) : start.crop.y,
            });
          }}
          onLostPointerCapture={() => { drag.current = null; }}
          onKeyDown={event => {
            const directions: Record<string, [number, number]> = { ArrowLeft: [5, 0], ArrowRight: [-5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] };
            const movement = directions[event.key];
            if (!movement || !image || busy) return;
            event.preventDefault();
            setCrop(current => ({
              ...current,
              x: width > 1 ? clamp(current.x + movement[0], 0, 100) : current.x,
              y: height > 1 ? clamp(current.y + movement[1], 0, 100) : current.y,
            }));
          }}>
          <Image key={source} src={source} alt="Photo crop preview" width={512} height={512} unoptimized draggable={false}
            style={{ width: `${width * 100}%`, height: `${height * 100}%`, left: `${left * 100}%`, top: `${top * 100}%` }}
            onLoad={event => setLoaded({ source, image: event.currentTarget })}
            onError={() => setError("Could not open this photo. Choose another image.")} />
        </div> : <Avatar name={name} size={96} firstInitialOnly />}
        {image ? <div className="profile-photo-adjust">
          <p>Drag to reposition</p>
          <div className="profile-photo-zoom" role="group" aria-label="Photo zoom">
            <Button type="button" variant="ghost" aria-label="Zoom out" disabled={busy || crop.zoom <= 1}
              onClick={() => setCrop(current => ({ ...current, zoom: clamp(current.zoom - 0.1, 1, 3) }))}>−</Button>
            <output aria-label="Zoom level">{Math.round(crop.zoom * 100)}%</output>
            <Button type="button" variant="ghost" aria-label="Zoom in" disabled={busy || crop.zoom >= 3}
              onClick={() => setCrop(current => ({ ...current, zoom: clamp(current.zoom + 0.1, 1, 3) }))}>+</Button>
          </div>
        </div> : null}
        <input ref={fileInput} type="file" hidden accept={formats.join(",")} onChange={event => {
          selectPhoto(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }} />
        {error ? <p role="alert">{error}</p> : null}
        <div className="profile-photo-actions">
          {source ? <Button type="button" disabled={!image || busy} onClick={() => void save()}>Save photo</Button> : null}
          <Button type="button" variant={source ? "secondary" : "primary"} disabled={busy}
            onClick={() => fileInput.current?.click()}>Choose photo</Button>
          {photo.path && !replacement ? <Button type="button" variant="ghost" disabled={busy} onClick={() => void save(true)}>Remove photo</Button> : null}
          <Button type="button" variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
        </div>
        <small className="profile-photo-formats">JPG, PNG or WebP · up to 2 MB</small>
      </div>
    </Modal>
  </>;
}
