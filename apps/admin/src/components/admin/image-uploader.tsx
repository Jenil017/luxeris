import { useRef, useState } from "react";
import { api, humanizeError } from "@lux/ui/api";
import { PlusIcon, XIcon } from "@lux/ui/icons";
import { Spinner } from "../ui/button";
import { mediaUrl } from "../../lib";

// Mirrors the API's limits so a wrong file fails instantly, before any upload.
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Uploads to /admin/upload and keeps the resulting URLs in a hidden field
 * (`name`), newline-separated when `multiple`. The trigger is a real button so
 * the field's <label> and the keyboard both reach it.
 */
export default function ImageUploader({
  id,
  describedBy,
  name,
  initial,
  multiple = false,
  onError,
}: {
  id: string;
  describedBy: string;
  name: string;
  initial: string[];
  multiple?: boolean;
  onError: (message: string | undefined) => void;
}) {
  const [urls, setUrls] = useState<string[]>(initial.filter(Boolean));
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function onFiles(files: File[]) {
    onError(undefined);
    const bad = files.find((f) => !ALLOWED_TYPES.includes(f.type)) ?? files.find((f) => f.size > MAX_BYTES);
    if (bad) {
      onError(ALLOWED_TYPES.includes(bad.type) ? `“${bad.name}” is over 5 MB. Use a smaller image.` : `“${bad.name}” isn't a JPEG, PNG, WebP, AVIF or GIF image.`);
      return;
    }
    setBusy(true);
    try {
      const added: string[] = [];
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        added.push((await api<{ url: string }>("/admin/upload", { method: "POST", body })).url);
      }
      setUrls((prev) => (multiple ? [...prev, ...added] : added.slice(-1)));
    } catch (err) {
      onError(humanizeError(err, "The upload didn't go through. Please try again."));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <input type="hidden" name={name} value={multiple ? urls.join("\n") : (urls[0] ?? "")} />
      <div className="flex flex-wrap gap-3">
        {urls.map((u, i) => (
          <div key={u} className="relative size-20 overflow-hidden rounded-lg border border-line bg-cream-dark">
            <img src={mediaUrl(u)} alt={`Image ${i + 1}`} className="absolute inset-0 size-full object-cover" />
            <button
              type="button"
              onClick={() => setUrls((prev) => prev.filter((x) => x !== u))}
              aria-label={`Remove image ${i + 1}`}
              className="absolute top-0 right-0 flex size-9 items-start justify-end p-1"
            >
              <span className="flex size-6 items-center justify-center rounded-full bg-ink/75 text-cream">
                <XIcon size={14} />
              </span>
            </button>
          </div>
        ))}
        <button
          id={id}
          type="button"
          aria-describedby={describedBy}
          disabled={busy}
          onClick={() => input.current?.click()}
          className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line bg-white text-xs text-muted transition-colors hover:border-primary hover:text-primary disabled:cursor-wait"
        >
          {busy ? <Spinner /> : <PlusIcon size={18} />}
          {busy ? "Uploading" : multiple || urls.length === 0 ? "Upload" : "Replace"}
        </button>
        <input
          ref={input}
          type="file"
          tabIndex={-1}
          aria-hidden="true"
          accept={ALLOWED_TYPES.join(",")}
          multiple={multiple}
          className="sr-only"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) void onFiles(files);
          }}
        />
      </div>
    </div>
  );
}
