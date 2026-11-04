const DASHBOARD_EDITORS = new Set([
  "hannah.shu@flyzipline.com",
  "justin.barlage@flyzipline.com",
  "jared.johnson@flyzipline.com",
  "gio.baena@flyzipline.com",
  "johnny.axtell@flyzipline.com",
  "ray.burris@flyzipline.com",
  "pavani.tenneti@flyzipline.com",
  "eddy.ceniceros@flyzipline.com",
  "owome.bernard@flyzipline.com",
  "marshall.crabtree@flyzipline.com",
  "hunter.norrie@flyzipline.com",
  "jacob.diaz@flyzipline.com",
  "lloyd.smith@flyzipline.com",
  "evan.britton@flyzipline.com",
  "tom.pooler@flyzipline.com",
  "matthew.galofaro@flyzipline.com",
  "mark.truty@flyzipline.com",
]);

export function isDashboardEditor(email: string | null | undefined): boolean {
  return Boolean(email && DASHBOARD_EDITORS.has(email.trim().toLowerCase()));
}

// These existing editors manage access. Newly added editors do not inherit it.
export function dashboardAccessManagers(): string[] {
  return [...DASHBOARD_EDITORS];
}
