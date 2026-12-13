import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// AC-31 / NFR-07: the game rules must not depend on the browser, storage, the clock or randomness.
const FORBIDDEN = [
    /\bdocument\b/, /\bwindow\b/, /\blocalStorage\b/, /\bsessionStorage\b/, /\bnavigator\b/, /\bfetch\s*\(/,
    /Math\.random/, /Date\.now/, /new Date\b/, /performance\.now/, /\bsetTimeout\b/, /\bsetInterval\b/,
    /requestAnimationFrame/
];

const dir = new URL("../src/core/", import.meta.url);
const stripComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

for (const file of readdirSync(dir).filter((name) => name.endsWith(".js"))) {
    test(`core/${file} uses no browser, storage, clock or randomness`, () => {
        const code = stripComments(readFileSync(new URL(file, dir), "utf8"));

        for (const pattern of FORBIDDEN) assert.equal(pattern.test(code), false, `${file} uses ${pattern}`);

        for (const [, from] of code.matchAll(/from\s+"([^"]+)"/g)) {
            assert.ok(from.startsWith("./") && !from.includes("/ui/"), `${file} imports ${from}; core may import only other core files`);
        }
    });
}
