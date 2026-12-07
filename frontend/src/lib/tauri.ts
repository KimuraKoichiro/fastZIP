import { invoke } from "@tauri-apps/api/core";

export async function tauriInvoke<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (err) {
    throw new Error(typeof err === "string" ? err : err instanceof Error ? err.message : String(err));
  }
}
