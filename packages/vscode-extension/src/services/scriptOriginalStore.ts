import { createHash } from "node:crypto";
import { Uri } from "vscode";
import type { Logger } from "../shared/logger";
import {
  filePathOf,
  indexKeyOf,
  parseScriptIndex,
  serializeScriptIndex,
} from "../shared/explorer/scriptIndex";
import type { ScriptIndex, ScriptLink } from "../shared/explorer/scriptIndex";
import type { ITextFileService } from "./textFileService";

/** A downloaded file and the SuperOffice version stored for it. */
export interface StoredOriginal {
  readonly file: Uri;
  readonly content: string;
  /** Where the script came from, or `undefined` when its index entry does not say. */
  readonly link: ScriptLink | undefined;
}

/**
 * Keeps the SuperOffice version of each downloaded script on disk, mirroring Git's object store:
 * `.superoffice/objects/<sha1>` holds the content, `.superoffice/index.json` maps each file's
 * workspace-relative path to its SHA1 and to where the script came from in SuperOffice.
 */
export interface IScriptOriginalStore {
  /**
   * Reads every stored version. Entries whose object is missing are left out, with a warning.
   * @returns The files with their stored versions.
   */
  readAll(): Promise<StoredOriginal[]>;

  /**
   * Stores a file's SuperOffice version: writes the object (unless one with the same content is
   * already there) and points the file's index entry at it, with where the script came from.
   * @param file - The downloaded file, inside the workspace folder.
   * @param content - The script's source code in SuperOffice.
   * @param link - Where the script came from, or `undefined` when that is not known; the entry is
   * then written as not linked.
   * @returns Resolves once the object and the index are written.
   * @throws FileSystemError when a file cannot be written.
   */
  save(file: Uri, content: string, link: ScriptLink | undefined): Promise<void>;
}

/** Stores the SuperOffice versions of downloaded scripts in the workspace's `.superoffice` folder. */
export class ScriptOriginalStore implements IScriptOriginalStore {
  /**
   * @param textFiles - Reads and writes the index and the objects.
   * @param workspaceRoot - The workspace folder that holds the downloaded scripts.
   * @param log - Records entries that cannot be read.
   */
  constructor(
    private readonly textFiles: ITextFileService,
    private readonly workspaceRoot: Uri,
    private readonly log: Logger,
  ) {}

  public async readAll(): Promise<StoredOriginal[]> {
    const originals: StoredOriginal[] = [];
    for (const [key, { sha1, link }] of Object.entries(await this.readIndex())) {
      const content = await this.textFiles.readFile(this.objectUri(sha1));
      if (content === undefined) {
        this.log.warn(
          `The server version of ${key} is missing from .superoffice/objects, so it is not tracked.`,
        );
        continue;
      }
      const file = this.workspaceRoot.with({ path: filePathOf(this.workspaceRoot.path, key) });
      originals.push({ file, content, link });
    }
    return originals;
  }

  public async save(file: Uri, content: string, link: ScriptLink | undefined): Promise<void> {
    const sha1 = createHash("sha1").update(content, "utf8").digest("hex");
    const objectUri = this.objectUri(sha1);
    // Content-addressed: an object with this hash already holds the same content.
    if (!(await this.textFiles.exists(objectUri))) {
      await this.textFiles.writeFile(objectUri, content);
    }
    const index = { ...(await this.readIndex()) };
    index[indexKeyOf(this.workspaceRoot.path, file.path)] = { sha1, link };
    await this.textFiles.writeFile(this.indexUri(), serializeScriptIndex(index));
  }

  /**
   * Reads `index.json`, or an empty index when it does not exist yet or is not valid.
   * @returns The safe entries.
   */
  private async readIndex(): Promise<ScriptIndex> {
    const text = await this.textFiles.readFile(this.indexUri());
    if (text === undefined) {
      return {};
    }
    const parsed = parseScriptIndex(text);
    if (!parsed) {
      this.log.warn(".superoffice/index.json is not valid, so no downloaded scripts are tracked.");
      return {};
    }
    if (parsed.dropped > 0) {
      this.log.warn(
        `${parsed.dropped} entry(s) in .superoffice/index.json are not valid, so those scripts are not tracked.`,
      );
    }
    return parsed.index;
  }

  private indexUri(): Uri {
    return Uri.joinPath(this.workspaceRoot, ".superoffice", "index.json");
  }

  private objectUri(sha1: string): Uri {
    return Uri.joinPath(this.workspaceRoot, ".superoffice", "objects", sha1);
  }
}
