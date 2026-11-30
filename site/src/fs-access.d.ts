// The File System Access API's parts used by folder.ts (Chrome and Edge), which
// TypeScript's DOM types don't all have yet.
interface FileSystemHandlePermissionDescriptor { mode?: "read" | "readwrite" }
interface FileSystemHandle {
	queryPermission(d?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
	requestPermission(d?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
}
interface FileSystemDirectoryHandle {
	entries(): AsyncIterableIterator<[string, FileSystemDirectoryHandle | FileSystemFileHandle]>;
}
interface Window {
	showDirectoryPicker(options?: { id?: string; mode?: "read" | "readwrite"; startIn?: string }): Promise<FileSystemDirectoryHandle>;
}
