/** A carried archive of an earlier release, unpacked under the system's temporary folder (scripts/carried-archive.mjs). */
export interface CarriedArchive {
  readonly version: string;
  readonly sha256: string;
  /** The unpacked dist/ folder. */
  readonly dist: string;
  /** Imports a module of the archive's dist/, such as "time.js". */
  load(name: string): Promise<unknown>;
  /** Deletes the unpacked folder. */
  remove(): void;
}

export function unpackCarried(version: string): CarriedArchive;
