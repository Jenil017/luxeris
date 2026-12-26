// Responsive widths through Cloudflare Images (`/cdn-cgi/image/...`). Off until
// image transformations are enabled on the zone (set VITE_IMAGE_RESIZE=1 then);
// with it off, images keep their single `src` so nothing breaks.
const RESIZE = import.meta.env.VITE_IMAGE_RESIZE === "1";
const WIDTHS = [320, 480, 640, 960, 1280];

const resized = (src: string, width: number) =>
  `/cdn-cgi/image/width=${width},quality=80,format=auto/${src.replace(/^\//, "")}`;

/** `srcSet` + `sizes` props for an <img>; `sizes` describes its rendered width. */
export function responsive(src: string, sizes: string) {
  if (!RESIZE || !src) return {};
  return { srcSet: WIDTHS.map((w) => `${resized(src, w)} ${w}w`).join(", "), sizes };
}
