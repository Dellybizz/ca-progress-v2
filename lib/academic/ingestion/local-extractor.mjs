import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../../../tools/academic-ingestion/extract.py", import.meta.url));

export function createLocalExtractor(python = "python3") {
  function extract(bytes, page) {
    return new Promise((resolve, reject) => {
      const process = spawn(python, [script, String(page)], { stdio: ["pipe", "pipe", "ignore"], timeout: 60_000, killSignal: "SIGKILL" });
      const chunks = [];
      let size = 0;
      process.stdout.on("data", chunk => {
        size += chunk.length;
        if (size <= 512_000) chunks.push(chunk);
        else process.kill("SIGKILL");
      });
      process.stdin.on("error", reject);
      process.on("error", reject);
      process.on("close", code => {
        if (code !== 0) return reject(new Error("PDF extractor failed"));
        try { resolve(JSON.parse(Buffer.concat(chunks))); } catch (error) { reject(error); }
      });
      process.stdin.end(Buffer.from(bytes));
    });
  }
  return { inspect: bytes => extract(bytes, 0), page: extract };
}
