export interface CollectedFile {
  file: File;
  path: string;
}

const JUNK = /^(\.|~\$|thumbs\.db$|desktop\.ini$)/i;

export function fromFileList(list: FileList): { files: CollectedFile[]; skipped: number } {
  return withoutJunk([...list].map((file) => ({ file, path: file.webkitRelativePath || file.name })));
}

/** Entri harus diambil sinkron: DataTransfer dikosongkan begitu handler drop selesai. */
export function fromDataTransfer(data: DataTransfer): Promise<{ files: CollectedFile[]; skipped: number }> {
  const entries = [...data.items].flatMap((item) => {
    const entry = item.kind === 'file' ? item.webkitGetAsEntry() : null;
    return entry ? [entry] : [];
  });
  if (entries.length === 0) return Promise.resolve(fromFileList(data.files));
  return Promise.all(entries.map(walk)).then((groups) => withoutJunk(groups.flat()));
}

function withoutJunk(files: CollectedFile[]) {
  const kept = files.filter((f) => !JUNK.test(f.file.name));
  return { files: kept, skipped: files.length - kept.length };
}

async function walk(entry: FileSystemEntry): Promise<CollectedFile[]> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
    return [{ file, path: entry.fullPath.replace(/^\//, '') }];
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const children: FileSystemEntry[] = [];
  // readEntries mengembalikan paling banyak 100 entri per panggilan.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) break;
    children.push(...batch);
  }
  return (await Promise.all(children.map(walk))).flat();
}
