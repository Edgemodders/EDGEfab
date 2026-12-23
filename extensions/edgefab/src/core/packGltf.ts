// A .gltf with its data and pictures in files beside it, packed into one GLB: a Desk item keeps its source as one
// file. Its JSON is kept as it is (the asset generator tells who made the model, and so its front).
import * as fs from "node:fs";
import * as path from "node:path";

interface Gltf {
  buffers?: { uri?: string; byteLength: number }[];
  bufferViews?: { buffer: number; byteOffset?: number; byteLength: number }[];
  images?: { uri?: string; mimeType?: string; bufferView?: number }[];
}

const ImageTypes: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ktx2": "image/ktx2" };

export function packGltf(file: string): Buffer {
  let json: Gltf;
  try {
    json = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")) as Gltf;
  } catch (e) {
    throw new Error(`${path.basename(file)} could not be read as glTF: ${e instanceof Error ? e.message : String(e)}`);
  }
  const bytes = (uri: string): Buffer => {
    if (uri.startsWith("data:")) {
      const comma = uri.indexOf(",");
      return /;base64/i.test(uri.slice(0, comma)) ? Buffer.from(uri.slice(comma + 1), "base64") : Buffer.from(decodeURIComponent(uri.slice(comma + 1)));
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(uri)) throw new Error(`${path.basename(file)} points at ${uri}, which isn't a file beside it.`);
    const at = path.join(path.dirname(file), decodeURIComponent(uri));
    if (!fs.existsSync(at)) throw new Error(`${path.basename(file)} needs ${decodeURIComponent(uri)} beside it, and it isn't there. Keep a .gltf's files together, or export a GLB.`);
    return fs.readFileSync(at);
  };
  const chunks: Buffer[] = [];
  let length = 0;
  const put = (b: Buffer): number => {
    const at = length;
    const pad = (4 - (b.length % 4)) % 4;
    chunks.push(b, Buffer.alloc(pad));
    length += b.length + pad;
    return at;
  };
  const starts = (json.buffers ?? []).map((b) => put(b.uri === undefined ? Buffer.alloc(b.byteLength) : bytes(b.uri)));
  for (const v of json.bufferViews ?? []) {
    v.byteOffset = (v.byteOffset ?? 0) + starts[v.buffer];
    v.buffer = 0;
  }
  for (const image of json.images ?? []) {
    if (image.uri === undefined) continue;
    const data = bytes(image.uri);
    image.mimeType ??= /^data:([^;,]+)/.exec(image.uri)?.[1] ?? ImageTypes[path.extname(image.uri).toLowerCase()] ?? "image/png";
    delete image.uri;
    (json.bufferViews ??= []).push({ buffer: 0, byteOffset: put(data), byteLength: data.length });
    image.bufferView = json.bufferViews.length - 1;
  }
  if (length) json.buffers = [{ byteLength: length }];
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = (type: number, n: number) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(n, 0);
    h.writeUInt32LE(type, 4);
    return h;
  };
  const body = [head(0x4e4f534a, text.length), text, ...(length ? [head(0x004e4942, length), ...chunks] : [])];
  const top = Buffer.alloc(12);
  top.writeUInt32LE(0x46546c67, 0);
  top.writeUInt32LE(2, 4);
  top.writeUInt32LE(12 + body.reduce((n, b) => n + b.length, 0), 8);
  return Buffer.concat([top, ...body]);
}
