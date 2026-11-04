export function PATCH() {
  return Response.json(
    { error: "Tower editing is unavailable until the live Snowflake connection is enabled." },
    { status: 503 },
  );
}
