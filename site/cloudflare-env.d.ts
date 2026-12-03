declare namespace Cloudflare {
  interface Env {
    SECRET_GRAFANA_API_TOKEN?: { get(): Promise<string | null> };
    SECRET_GRAFANA_DATASOURCE_UID?: { get(): Promise<string | null> };
    SECRET_RTK_RATE_API_URL?: { get(): Promise<string | null> };
    SECRET_RTK_RATE_API_TOKEN?: { get(): Promise<string | null> };
    DB?: D1Database;
    BUCKET?: R2Bucket;
    SECRET_SLACK_WEBHOOK_URL?: { get(): Promise<string | null> };
    SECRET_SLACK_BOT_TOKEN?: { get(): Promise<string | null> };
  }
}
