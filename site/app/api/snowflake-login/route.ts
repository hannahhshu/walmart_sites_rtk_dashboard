import { chatGPTSignInPath } from "@/app/chatgpt-auth";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { url: chatGPTSignInPath("/") },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
