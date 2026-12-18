// Browser adapters. The parser receives a bounded read-only file view, never a path.
import { Buffer } from "buffer";
import { unzlibSync } from "fflate";
import { sha256 } from "@noble/hashes/sha2.js";
export { Buffer };
export function inflateSync(input) {
  return Buffer.from(unzlibSync(input, { out: new Uint8Array(65536) }));
}
export function createHash() {
  return {
    update(value) {
      return {
        digest() {
          return Buffer.from(sha256(Buffer.from(value))).toString("hex");
        },
      };
    },
  };
}
function unavailable() {
  throw Error("No filesystem access");
}
export {
  unavailable as statSync,
  unavailable as readFileSync,
  unavailable as readSync,
  unavailable as fstatSync,
  unavailable as openSync,
  unavailable as closeSync,
  unavailable as basename,
};
