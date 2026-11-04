import { env } from "cloudflare:workers";

// Verified fallbacks for temporary Slack directory failures.
// Channel members verified 2026-11-01; Nestor verified 2026-11-02.
const REQUESTER_IDS: Readonly<Record<string, string>> = Object.freeze({
  "evan.britton@flyzipline.com": "U024X6KKF2R",
  "eddy.ceniceros@flyzipline.com": "U08AYE5JH1Q",
  "owome.bernard@flyzipline.com": "U0939RJS3E2",
  "jacob.diaz@flyzipline.com": "U09D8HJM4UF",
  "lloyd.smith@flyzipline.com": "U09DDHX5N2Z",
  "marshall.crabtree@flyzipline.com": "U09DDHXU0JZ",
  "matthew.galofaro@flyzipline.com": "U09FQB0BV6X",
  "jared.johnson@flyzipline.com": "U09J4ACDD0T",
  "hunter.norrie@flyzipline.com": "U09RF5TBJU8",
  "pavani.tenneti@flyzipline.com": "U0A2A8F74MB",
  "gio.baena@flyzipline.com": "U0AS8CQSE02",
  "mark.truty@flyzipline.com": "U0B77GTV1CG",
  "johnny.axtell@flyzipline.com": "U0BHDRK158T",
  "nick.fergel@flyzipline.com": "U0BL83K6QG7",
  "tom.pooler@flyzipline.com": "U0BLPEF0ETU",
  "justin.barlage@flyzipline.com": "U0BLVJCGWFK",
  "hannah.shu@flyzipline.com": "U0BUG9BS6Q3",
  "nestor.arteaga@flyzipline.com": "U0AQBGN6ENR",
  "jason.proud@flyzipline.com": "U0BKBFHLB0B",
});

export function requesterSlackId(email: string | null | undefined): string | undefined {
  const normalized = email?.trim().toLowerCase();
  return normalized && Object.hasOwn(REQUESTER_IDS, normalized) ? REQUESTER_IDS[normalized] : undefined;
}

export async function lookupRequesterSlackId(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error("Invalid requester email.");
  const token = await env.SECRET_SLACK_BOT_TOKEN?.get();
  if (!token?.startsWith("xoxb-")) throw new Error("Slack bot token is unavailable.");
  const url = new URL("https://slack.com/api/users.lookupByEmail");
  url.searchParams.set("email", normalized);
  const response = await fetch(url.toString(), { method: "GET", headers: { Authorization: `Bearer ${token}` },
    redirect: "manual", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Slack lookup HTTP ${response.status}.`);
  const result = await response.json() as { ok?: boolean; error?: string;
    user?: { id?: string; team_id?: string; deleted?: boolean; is_bot?: boolean; profile?: { email?: string } } };
  if (!result.ok) {
    const code = typeof result.error === "string" && /^[a-z_]+$/.test(result.error) ? result.error : "request_failed";
    throw new Error(`Slack requester lookup: ${code}.`);
  }
  const user = result.user;
  if (!user?.id || !/^[UW][A-Z0-9]{8,}$/.test(user.id) || user.deleted || user.is_bot ||
      user.team_id !== "T1NMQSRKN" || user.profile?.email?.trim().toLowerCase() !== normalized) {
    throw new Error("Slack requester account could not be verified.");
  }
  return user.id;
}

export async function resolveRequesterSlackId(email: string): Promise<string | undefined> {
  try { return await lookupRequesterSlackId(email); }
  catch { return requesterSlackId(email); }
}

export async function requesterMentionStatus() {
  try {
    const id = await lookupRequesterSlackId("hannah.shu@flyzipline.com");
    return { automaticLookup: id === "U0BUG9BS6Q3", lastError: null };
  } catch (error) {
    return { automaticLookup: false, lastError: error instanceof Error ? error.message : "Slack lookup unavailable." };
  }
}
