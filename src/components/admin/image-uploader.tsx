"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { upload } from "@vercel/blob/client";

export default function ImageUploader({
  name,
  initial,
  multiple = false,
}: {
  name: string;
  initial?: string | string[] | null;
  multiple?: boolean;
}) {
  const initArr = (
    Array.isArray(initial) ? initial : initial ? [initial] : []
  ).filter(Boolean) as string[];
  const [urls, setUrls] = useState<string[]>(initArr);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  async function onFiles(files: FileList) {
    setBusy(true);
    setError(null);
    try {
      const added: string[] = [];
      for (const file of Array.from(files)) {
        const blob = await upload(file.name, file, {
          access: "public",
          handleUploadUrl: "/api/admin/upload",
        });
        added.push(blob.url);
      }
      setUrls((prev) => (multiple ? [...prev, ...added] : added.slice(-1)));
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Upload failed (is BLOB_READ_WRITE_TOKEN set?)",
      );
    }
    setBusy(false);
    if (ref.current) ref.current.value = "";
  }

  function remove(u: string) {
    setUrls((prev) => prev.filter((x) => x !== u));
  }

  const value = multiple ? urls.join("\n") : (urls[0] ?? "");

  return (
    <div>
      {multiple ? (
        <textarea name={name} value={value} readOnly hidden />
      ) : (
        <input type="hidden" name={name} value={value} readOnly />
      )}
      <div className="mt-1.5 flex flex-wrap gap-3">
        {urls.map((u) => (
          <div
            key={u}
            className="relative h-20 w-20 overflow-hidden rounded-lg border border-line bg-cream-dark"
          >
            <Image src={u} alt="" fill sizes="80px" className="object-cover" />
            <button
              type="button"
              onClick={() => remove(u)}
              aria-label="Remove image"
              className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink/70 text-xs text-cream"
            >
              ×
            </button>
          </div>
        ))}
        <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-line text-center text-xs text-muted transition-colors hover:border-primary hover:text-primary">
          {busy ? (
            "Uploading…"
          ) : (
            <>
              <span className="text-lg leading-none">+</span>
              <span>Upload</span>
            </>
          )}
          <input
            ref={ref}
            type="file"
            accept="image/*"
            multiple={multiple}
            className="hidden"
            onChange={(e) =>
              e.target.files && e.target.files.length > 0
                ? onFiles(e.target.files)
                : null
            }
          />
        </label>
      </div>
      {error ? <p className="mt-1 text-xs text-berry">{error}</p> : null}
    </div>
  );
}
