import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderEmails } from './emails';

const target = join(import.meta.dirname, '../api/src/Gandrius.Infrastructure/Email/Templates');

for (const { name, files } of await renderEmails()) {
  await mkdir(join(target, name), { recursive: true });
  for (const [file, content] of Object.entries(files))
    await writeFile(join(target, name, file), `${content}\n`);
}
