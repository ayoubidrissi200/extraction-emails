import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function writeJson(filePath, offers) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(offers, null, 2)}\n`, 'utf8');
  await rename(tempPath, filePath);
}
