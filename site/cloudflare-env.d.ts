declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    SECRET_SLACK_WEBHOOK_URL?: { get(): Promise<string | null> };
    SECRET_SLACK_BOT_TOKEN?: { get(): Promise<string | null> };
  }
}
