import type { HierarchyEntity } from "@superoffice/webapi";
import type { ScriptFolder } from "../explorer/explorerData";

/**
 * Flattens the `Scripts` hierarchy into a list of folders. The entities may come as a flat list or
 * nested in `children`; both are read, and a folder listed twice is kept once.
 * Entities without an ID or a name are skipped. A `parentId` of 0 or less (top-level folders
 * have -1) means the folder has no parent.
 * @param entities - The hierarchy entities from `GetAllInDomain`.
 * @returns The folders, each once, in the order they were first found.
 */
export function toScriptFolders(entities: readonly HierarchyEntity[]): ScriptFolder[] {
  const folders = new Map<number, ScriptFolder>();
  const visit = (entity: HierarchyEntity, parentId: number | undefined): void => {
    const { hierarchyId, name } = entity;
    if (hierarchyId && name && !folders.has(hierarchyId)) {
      const ownParent =
        entity.parentId !== undefined && entity.parentId > 0 ? entity.parentId : undefined;
      folders.set(hierarchyId, { hierarchyId, parentId: ownParent ?? parentId, name });
    }
    entity.children?.forEach((child) => visit(child, hierarchyId || undefined));
  };
  entities.forEach((entity) => visit(entity, undefined));
  return [...folders.values()];
}
