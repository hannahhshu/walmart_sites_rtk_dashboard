// Temporary human membership snapshot verified in Slack's DFW GSSO group on
// 2026-11-03, plus Hannah and Pavani. Group rotation requires updating this allowlist.
const APPROVERS = new Set([
  "hannah.shu@flyzipline.com", "justin.barlage@flyzipline.com",
  "tom.pooler@flyzipline.com", "vicente.ibarra@flyzipline.com",
  "pavani.tenneti@flyzipline.com",
]);

export function canConfirmNtrip(email: string | null | undefined) {
  return Boolean(email && APPROVERS.has(email.trim().toLowerCase()));
}
