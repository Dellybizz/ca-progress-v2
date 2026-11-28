import {fileURLToPath} from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");

test("Community uses a per-channel Durable Object coordinator for ephemeral state", () => {
  const coordinator = read("community-coordinator.ts");
  const config = read("wrangler.jsonc");
  const provider = read("lib/community/realtime-provider.ts");
  assert.match(coordinator, /class CommunityChannelCoordinator/);
  assert.match(coordinator, /getWebSockets/);
  assert.match(coordinator, /type:"presence\.changed"/);
  assert.match(coordinator, /type:"typing\.changed"/);
  assert.match(coordinator, /webSocketMessage/);
  assert.match(config, /COMMUNITY_COORDINATORS/);
  assert.match(config, /CommunityChannelCoordinator/);
  assert.match(provider, /SocketCtor/);
  assert.match(provider, /MAX_RECONNECT_MS/);
  assert.match(provider, /socket\.addEventListener\("close"/);
});

test("Community realtime is authorized before the Durable Object is reached", () => {
  const route = read("app/api/community/channels/[channel]/realtime/route.ts");
  assert.match(route, /getCommunityChannelAccess/);
  assert.match(route, /access\.allowed \? new Response\(null, \{ status: 204 \}\)/);
  const worker=read("custom-worker.ts");
  const authorize=worker.indexOf("const permission = await openNextWorker.fetch(forwarded, env, ctx)");
  const reject=worker.indexOf("if (permission.status !== 204) return permission",authorize);
  const connect=worker.indexOf("coordinators.get(coordinators.idFromName(channel)).fetch(request)",reject);
  assert.ok(authorize>=0&&reject>authorize&&connect>reject,"denied requests must never reach the Durable Object");
  assert.match(worker,/forwarded\.headers\.delete\("x-ca-internal-realtime"\)/);
});

test("Community chat keeps D1 pagination while typed deltas replace refresh-only delivery", () => {
  const messages = read("app/api/community/channels/[channel]/messages/route.ts");
  const phase7 = read("lib/community/phase7.ts");
  const chat = read("components/community/community-chat.tsx");
  assert.match(messages, /getPhase7CommunityMessagePage/);
  assert.match(phase7, /PAGE_SIZE = 30/);
  assert.match(phase7, /m\.sequence_id<\?/);
  assert.match(read("app/api/community/channels/[channel]/options/route.ts"), /private, no-store/);
  assert.match(messages, /Cache-Control.*private, no-store/);
  assert.match(chat, /channelSlug: model\.channel\.slug/);
  assert.match(chat, /type: "refresh", reason: "message"/);
  assert.match(chat, /type: "refresh", reason: "reaction"/);
  assert.match(chat, /nextCursor/);
  assert.match(chat, /loadOlder/);
  assert.match(read("lib/community/realtime-events.ts"), /message\.created/);
});

test("Durable Object events cannot write messages or bypass Community authorization", () => {
  const coordinator = read("community-coordinator.ts");
  assert.doesNotMatch(coordinator, /INSERT INTO|UPDATE community_messages|DELETE FROM|moderation_status/);
  assert.match(read("lib/community/service.ts"), /getCommunityChannelAccess/);
});
