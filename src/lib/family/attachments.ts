import type { Attachment } from "../../data/contracts/family.ts";

/*
 * Attachments on messages, homework and feedback (portal Batch 4; plan §4.3
 * "reply (text + file)", §4.2 homework and feedback). Pure, so the browser
 * check, the server check and the tests share one rule.
 *
 * On the preview the file never leaves the browser: the form sends only its
 * name, size and type, and the page says so. Where the file would be kept in
 * the live system is written in src/data/contracts/family.ts (Attachment).
 */

export const ATTACH_MAX_BYTES = 10 * 1024 * 1024;

/** What can be attached: a photo, a PDF, or a recording (recitation homework). */
const KINDS: Record<string, { label: string; types: string[] }> = {
  jpg: { label: "photo", types: ["image/jpeg"] },
  jpeg: { label: "photo", types: ["image/jpeg"] },
  png: { label: "photo", types: ["image/png"] },
  heic: { label: "photo", types: ["image/heic", "image/heif"] },
  pdf: { label: "PDF", types: ["application/pdf"] },
  mp3: { label: "recording", types: ["audio/mpeg", "audio/mp3"] },
  m4a: { label: "recording", types: ["audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac"] },
  wav: { label: "recording", types: ["audio/wav", "audio/x-wav", "audio/wave"] },
};

/** For the file input's accept attribute. */
export const ATTACH_ACCEPT = Object.keys(KINDS)
  .map((ext) => `.${ext}`)
  .join(",");

export const ATTACH_HINT = "A photo, a PDF or a recording (MP3, M4A or WAV), up to 10 MB.";

const extOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";

export function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
}

/** Why this file cannot be attached, or null. Some phones send no type for .heic or .m4a: the extension decides then. */
export function attachmentProblem(file: { name: string; size: number; type: string }): string | null {
  const kind = KINDS[extOf(file.name)];
  if (!kind || (file.type && !kind.types.includes(file.type.toLowerCase()))) return "This type of file can’t be attached. Choose a photo, a PDF or a recording (MP3, M4A or WAV).";
  if (file.size <= 0) return "This file is empty. Choose another file.";
  if (file.size > ATTACH_MAX_BYTES) return `This file is ${sizeText(file.size)}. Choose a file up to 10 MB.`;
  if (file.name.length > 150) return "This file’s name is too long. Rename it and try again.";
  return null;
}

/**
 * The attachment a form sent (a JSON string of name, size and type), checked
 * again on the server. undefined: none was sent; a string: why it is refused.
 */
export function readAttachment(raw: FormDataEntryValue | null): Attachment | undefined | string {
  if (typeof raw !== "string" || !raw) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return "The attachment could not be read. Choose the file again.";
  }
  const p = parsed as Record<string, unknown>;
  if (!p || typeof p.name !== "string" || typeof p.size !== "number" || typeof p.type !== "string") return "The attachment could not be read. Choose the file again.";
  const file = { name: p.name.trim(), size: Math.round(p.size), type: p.type };
  return attachmentProblem(file) ?? file;
}

export const attachmentLabel = (a: Attachment) => `${a.name} (${KINDS[extOf(a.name)]?.label ?? "file"}, ${sizeText(a.size)})`;
