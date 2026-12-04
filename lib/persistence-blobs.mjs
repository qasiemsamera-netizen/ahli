import { getStore } from "@netlify/blobs";
import { emptyStore } from "./store-core.mjs";

const BLOB_KEY = "main-store";

export async function loadStore() {
  try {
    const blob = getStore({ name: "ahli-visitors", consistency: "strong" });
    const data = await blob.get(BLOB_KEY, { type: "json" });
    return data || emptyStore();
  } catch {
    return emptyStore();
  }
}

export async function saveStore(store) {
  const blob = getStore({ name: "ahli-visitors", consistency: "strong" });
  await blob.setJSON(BLOB_KEY, store);
}