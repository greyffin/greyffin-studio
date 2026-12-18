/** Sends a picked file to the studio's file store and returns the URL it is served from. */
export const uploadMedia = async (file: File): Promise<{ url: string }> => {
  const payload = new FormData();
  payload.append("file", file);
  const response = await fetch("/api/files", { method: "POST", body: payload });
  const answer: { url?: string; error?: string } = await response.json().catch(() => ({}));
  if (response.ok && answer.url) return { url: answer.url };
  throw new Error(answer.error ?? "Upload failed");
};
