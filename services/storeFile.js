import { mkdir, writeFile } from "fs/promises";
import path from "path";

const uploadsDir = path.resolve("uploads");

export async function storeFile(buffer, filename) {
  const storedName = path.basename(filename);
  await mkdir(uploadsDir, { recursive: true });
  await writeFile(path.join(uploadsDir, storedName), buffer);
  return `/uploads/${storedName}`;
}
