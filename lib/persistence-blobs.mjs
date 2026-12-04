import { getStore } from "@netlify/blobs";
import { emptyStore } from "./store-core.mjs";

const BLOB_KEY = "main-store";

function blob(context) {
  try {
    if (context?.site?.id) {
      return getStore({
        name: "ahli-visitors",
        siteID: context.site.id,
        token: process.env.NETLIFY_BLOBS_TOKEN,
      });
    }
  } catch {
    /* fall through */
  }
  return getStore("ahli-visitors");
}

export async function loadStore(context) {
  try {
    const store = blob(context);
    const data = await store.get(BLOB_KEY, { type: "json" });
    return data || emptyStore();
  } catch {
    return emptyStore();
  }
}

export async function saveStore(data, context) {
  try {
    const store = blob(context);
    await store.setJSON(BLOB_KEY, data);
  } catch {
    /* ignore save errors */
  }
}