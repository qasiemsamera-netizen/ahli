import fs from "fs";
import path from "path";
import { emptyStore } from "./store-core.mjs";

const DATA_FILE = path.join(process.cwd(), "data", "store.json");

export function loadStore() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const initial = emptyStore();
      fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
      fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), "utf8");
      return initial;
    }
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return emptyStore();
  }
}

export function saveStore(store) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}