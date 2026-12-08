/** Upload one image to the server. Returns the URL the app stores (e.g. "/objects/uploads/<id>"). */
export async function uploadPhoto(file: File | Blob, visibility: "public" | "private" = "public", filename = "photo"): Promise<string> {
  const form = new FormData();
  form.append("file", file, (file as File).name || filename);
  const res = await fetch(visibility === "public" ? "/api/photos/upload" : "/api/uploads/private", {
    method: "POST",
    body: form,
    credentials: "include",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Upload failed (${res.status})`);
  return body.url as string;
}
