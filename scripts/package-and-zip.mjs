import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
const outDir = "dist";
const zipName = `focuspay-mv3-${Date.now()}.zip`;
execSync(`zip -r ${zipName} ${outDir}`, { stdio: "inherit" });
console.log(`Packed: ${zipName}`);
