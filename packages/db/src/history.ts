export { acquireLock, releaseLock, renewLock, requireLock } from "./locking/edit-lock"
export type { Editor, Resource } from "./types/scope.type"
export { history, type Operation, readVersion, recordVersion } from "./versioning/history"
