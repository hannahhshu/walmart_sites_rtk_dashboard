// Legacy exports intentionally grant no individual access. Use the live Slack
// group check in dashboard-editors.ts for all dashboard authorization.
export function isDashboardEditor(_email: string | null | undefined): boolean { return false; }
export function dashboardAccessManagers(): string[] { return []; }
