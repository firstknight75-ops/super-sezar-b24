import { cpSync, mkdirSync } from "node:fs";

const standalone = ".next/standalone";
mkdirSync(`${standalone}/.next`, { recursive: true });
cpSync(".next/static", `${standalone}/.next/static`, { recursive: true });
cpSync("public", `${standalone}/public`, { recursive: true });
cpSync("python", `${standalone}/python`, {
  recursive: true,
  filter: name => !name.endsWith("__pycache__") && !name.endsWith(".pyc"),
});
