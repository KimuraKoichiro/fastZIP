import type { ArchiveEntry } from "../types";

export interface VirtualNode {
  name: string;
  fullPath: string;
  searchKey: string;
  isDir: boolean;
  uncompressedSize: number;
  compressedSize: number;
  hasSize: boolean;
  fileCount: number;
  entry?: ArchiveEntry;
}

export interface ArchiveTreeIndex {
  byFolder: Map<string, VirtualNode[]>;
  flatNodes: VirtualNode[];
  totalFiles: number;
  totalDirs: number;
  totalUncompressed: number;
  totalCompressed: number;
}

export function normalizeArchivePath(raw: string): string {
  return raw.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}

export function buildArchiveTreeIndex(entries: ArchiveEntry[]): ArchiveTreeIndex {
  const folderChildrenMap = new Map<string, Map<string, VirtualNode>>();
  const flatNodes: VirtualNode[] = [];

  const ensureFolder = (folderPath: string) => {
    let existing = folderChildrenMap.get(folderPath);
    if (!existing) {
      existing = new Map();
      folderChildrenMap.set(folderPath, existing);
    }
    return existing;
  };

  ensureFolder("");

  let totalFiles = 0;
  let totalDirs = 0;
  let totalUncompressed = 0;
  let totalCompressed = 0;

  for (const entry of entries) {
    const norm = normalizeArchivePath(entry.path);
    if (!norm) continue;

    const parts = norm.split("/").filter(Boolean);
    if (parts.length === 0) continue;

    const lastPart = parts[parts.length - 1];
    const uncomp = entry.uncompressed_size ?? 0;
    const comp = entry.compressed_size ?? 0;

    if (entry.is_dir) {
      totalDirs += 1;
    } else {
      totalFiles += 1;
      totalUncompressed += uncomp;
      totalCompressed += comp;
    }

    flatNodes.push({
      name: lastPart,
      fullPath: norm,
      searchKey: norm.toLowerCase(),
      isDir: entry.is_dir,
      uncompressedSize: uncomp,
      compressedSize: comp,
      hasSize: entry.uncompressed_size != null,
      fileCount: entry.is_dir ? 0 : 1,
      entry,
    });

    // Ensure intermediate directory nodes exist
    let accum = "";
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isLast = i === parts.length - 1;
      const parentPath = accum;
      accum = accum ? `${accum}/${part}` : part;

      const parentChildren = ensureFolder(parentPath);

      if (!isLast || entry.is_dir) {
        ensureFolder(accum);
        const existing = parentChildren.get(accum);
        if (!existing) {
          parentChildren.set(accum, {
            name: part,
            fullPath: accum,
            searchKey: accum.toLowerCase(),
            isDir: true,
            uncompressedSize: 0,
            compressedSize: 0,
            hasSize: false,
            fileCount: 0,
            entry: isLast ? entry : undefined,
          });
        }
      } else {
        parentChildren.set(accum, {
          name: part,
          fullPath: accum,
          searchKey: accum.toLowerCase(),
          isDir: false,
          uncompressedSize: uncomp,
          compressedSize: comp,
          hasSize: entry.uncompressed_size != null,
          fileCount: 1,
          entry,
        });
      }
    }
  }

  // Bottom-up roll up folder sizes & file counts
  const folderPaths = Array.from(folderChildrenMap.keys()).sort(
    (a, b) => b.split("/").filter(Boolean).length - a.split("/").filter(Boolean).length,
  );

  const folderTotals = new Map<string, { uncomp: number; comp: number; count: number; hasSize: boolean }>();

  for (const folderPath of folderPaths) {
    const children = folderChildrenMap.get(folderPath);
    if (!children) continue;
    let uncomp = 0;
    let comp = 0;
    let count = 0;
    let hasSize = false;

    for (const node of children.values()) {
      if (node.isDir) {
        const sub = folderTotals.get(node.fullPath);
        if (sub) {
          node.uncompressedSize = sub.uncomp;
          node.compressedSize = sub.comp;
          node.fileCount = sub.count;
          node.hasSize = sub.hasSize;
          uncomp += sub.uncomp;
          comp += sub.comp;
          count += sub.count;
          if (sub.hasSize) hasSize = true;
        }
      } else {
        uncomp += node.uncompressedSize;
        comp += node.compressedSize;
        count += 1;
        if (node.hasSize) hasSize = true;
      }
    }

    folderTotals.set(folderPath, { uncomp, comp, count, hasSize });
  }

  const byFolder = new Map<string, VirtualNode[]>();
  for (const [folderPath, childMap] of folderChildrenMap.entries()) {
    byFolder.set(folderPath, Array.from(childMap.values()));
  }

  return {
    byFolder,
    flatNodes,
    totalFiles,
    totalDirs,
    totalUncompressed,
    totalCompressed,
  };
}
