import { useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { uploadPhoto } from "@/lib/upload";
import { Loader2 } from "lucide-react";

interface PhotoUploaderProps {
  maxNumberOfFiles?: number;
  maxFileSize?: number;
  accept?: string;
  visibility?: "public" | "private";
  onUploaded: (urls: string[]) => void;
  onError?: (message: string) => void;
  buttonClassName?: string;
  buttonVariant?: "default" | "outline" | "secondary" | "ghost";
  children: ReactNode;
}

/**
 * Accessible photo picker + uploader. Uses a native file input (keyboard and screen-reader friendly)
 * and announces progress through a polite live region.
 */
export function ObjectUploader({
  maxNumberOfFiles = 1,
  maxFileSize = 10 * 1024 * 1024,
  accept = "image/jpeg,image/png,image/webp,image/heic,image/heif",
  visibility = "public",
  onUploaded,
  onError,
  buttonClassName,
  buttonVariant = "outline",
  children,
}: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function handleFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    const files = Array.from(list).slice(0, maxNumberOfFiles);
    const tooBig = files.find((f) => f.size > maxFileSize);
    if (tooBig) {
      const msg = `${tooBig.name} is larger than ${Math.round(maxFileSize / 1024 / 1024)} MB.`;
      setStatus(msg);
      onError?.(msg);
      return;
    }
    setBusy(true);
    const urls: string[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        setStatus(`Uploading photo ${i + 1} of ${files.length}…`);
        urls.push(await uploadPhoto(files[i], visibility));
      }
      setStatus(`${urls.length} photo${urls.length === 1 ? "" : "s"} uploaded.`);
      onUploaded(urls);
    } catch (e: any) {
      const msg = e?.message || "Upload failed";
      setStatus(msg);
      onError?.(msg);
      if (urls.length) onUploaded(urls);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={maxNumberOfFiles > 1}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => handleFiles(e.target.files)}
        data-testid="input-photo-file"
      />
      <Button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={buttonClassName}
        variant={buttonVariant}
        disabled={busy}
        aria-busy={busy}
        data-testid="button-upload-photos"
      >
        {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden="true" />}
        {children}
      </Button>
      <p role="status" aria-live="polite" className="text-sm text-muted-foreground mt-1 min-h-[1.25rem]">
        {status}
      </p>
    </div>
  );
}
