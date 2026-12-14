export const maxTicketFileBytes = 1048576;
export const ticketFileUploadPath = /^\/api\/tickets\/\d+\/attachments$/;

export function attachmentType(bytes, name) {
  const starts = (...prefix) => prefix.every((part, i) => bytes[i] === part);
  const type =
    /\.png$/i.test(name) && starts(137, 80, 78, 71, 13, 10, 26, 10)
      ? "image/png"
      : /\.jpe?g$/i.test(name) && starts(255, 216, 255)
        ? "image/jpeg"
        : /\.webp$/i.test(name) &&
            starts(82, 73, 70, 70) &&
            bytes[8] === 87 &&
            bytes[9] === 69 &&
            bytes[10] === 66 &&
            bytes[11] === 80
          ? "image/webp"
          : /\.pdf$/i.test(name) && starts(37, 80, 68, 70, 45)
            ? "application/pdf"
            : null;
  return type;
}

export async function readTicketFile(request) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const data = new Uint8Array(maxTicketFileBytes);
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return data.subarray(0, size);
    if (size + value.byteLength > data.byteLength) {
      await reader.cancel();
      return null;
    }
    data.set(value, size);
    size += value.byteLength;
  }
}

export function encodeTicketFile(bytes) {
  if (typeof bytes.toBase64 === "function") return bytes.toBase64();
  let value = "";
  for (let offset = 0; offset < bytes.length; offset += 8192)
    value += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return btoa(value);
}

export function serveTicketFile(file) {
  const name = encodeURIComponent(file.name).replace(
    /['()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  const inline = file.media_type.startsWith("image/");
  const contents = Uint8Array.from(atob(file.contents), (c) => c.charCodeAt(0));
  return new Response(contents, {
    headers: {
      "content-type": file.media_type,
      "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
    },
  });
}
