const EXPECTED_COLUMNS = [
  "SITE_NAME",
  "TOWER_ID",
  "TOWER_RTK_TAGS",
  "DOCK_ID",
  "ZIP_ID",
  "ZIP_LAST_SEEN_UTC",
  "IS_LOWERED",
  "DOCK_OPS_MODE",
  "OCCUPYING_ZIP_ID",
  "LOWERED_STATUS_TS",
] as const;

export type RtkDockZipRow = {
  SITE_NAME: string;
  TOWER_ID: string;
  TOWER_RTK_TAGS: string[];
  DOCK_ID: string | null;
  ZIP_ID: string | null;
  ZIP_LAST_SEEN_UTC: string | null;
  IS_LOWERED: boolean | null;
  DOCK_OPS_MODE: string | null;
  OCCUPYING_ZIP_ID: string | null;
  LOWERED_STATUS_TS: string | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function parseTimestamp(value: unknown, column: string): string | null {
  if (value === null || value === "") return null;
  if (typeof value !== "string") throw new Error(`Invalid ${column}`);

  let milliseconds: number;
  if (column === "LOWERED_STATUS_TS") {
    if (!/^\d+(?:\.\d+)?$/.test(value)) throw new Error(`Invalid ${column}`);
    milliseconds = Number(value) * 1000;
  } else {
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,9})?$/.test(value)) {
      throw new Error(`Invalid ${column}`);
    }
    milliseconds = Date.parse(`${value.replace(" ", "T")}Z`);
  }
  const date = new Date(milliseconds);
  if (!Number.isFinite(milliseconds) || Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ${column}`);
  }
  return date.toISOString();
}

function parseTags(value: unknown): string[] {
  if (typeof value !== "string") throw new Error("Invalid TOWER_RTK_TAGS");
  let tags: unknown;
  try {
    tags = JSON.parse(value);
  } catch {
    throw new Error("Invalid TOWER_RTK_TAGS");
  }
  if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === "string")) {
    throw new Error("Invalid TOWER_RTK_TAGS");
  }
  return tags;
}

function parseBoolean(value: unknown): boolean | null {
  if (value === null || value === "") return null;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error("Invalid IS_LOWERED");
}

function parseString(value: unknown, column: string): string | null {
  if (value === null || value === "") return null;
  if (typeof value !== "string") throw new Error(`Invalid ${column}`);
  return value;
}

export function decodeRtkDockZipRows(envelope: unknown): {
  queryId: string | null;
  rows: RtkDockZipRow[];
} {
  if (!isRecord(envelope) || !Array.isArray(envelope.content)) {
    throw new Error("Unexpected Snowflake response envelope");
  }
  const textBlocks = envelope.content.filter(
    (block) => isRecord(block) && block.type === "text" && typeof block.text === "string",
  );
  if (textBlocks.length !== 1) throw new Error("Unexpected Snowflake response content");

  let payload: unknown;
  try {
    payload = JSON.parse(textBlocks[0].text as string);
  } catch {
    throw new Error("Invalid Snowflake response content");
  }
  if (!isRecord(payload) || !isRecord(payload.result_set)) {
    throw new Error("Unexpected Snowflake result set");
  }
  const resultSet = payload.result_set;
  const metadata = resultSet.resultSetMetaData;
  const data = resultSet.data;
  if (
    !isRecord(metadata) ||
    !Array.isArray(metadata.rowType) ||
    metadata.rowType.length !== EXPECTED_COLUMNS.length ||
    !metadata.rowType.every(
      (column, index) => isRecord(column) && column.name === EXPECTED_COLUMNS[index],
    ) ||
    !Array.isArray(data) ||
    !Number.isSafeInteger(metadata.numRows) ||
    metadata.numRows !== data.length ||
    data.length > 10_000
  ) {
    throw new Error("Unexpected or incomplete Snowflake result shape");
  }

  const rows = data.map((row): RtkDockZipRow => {
    if (!Array.isArray(row) || row.length !== EXPECTED_COLUMNS.length) {
      throw new Error("Unexpected Snowflake row shape");
    }
    const siteName = parseString(row[0], "SITE_NAME");
    const towerId = parseString(row[1], "TOWER_ID");
    if (!siteName || !towerId) throw new Error("Missing Snowflake tower identity");
    return {
      SITE_NAME: siteName,
      TOWER_ID: towerId,
      TOWER_RTK_TAGS: parseTags(row[2]),
      DOCK_ID: parseString(row[3], "DOCK_ID"),
      ZIP_ID: parseString(row[4], "ZIP_ID"),
      ZIP_LAST_SEEN_UTC: parseTimestamp(row[5], "ZIP_LAST_SEEN_UTC"),
      IS_LOWERED: parseBoolean(row[6]),
      DOCK_OPS_MODE: parseString(row[7], "DOCK_OPS_MODE"),
      OCCUPYING_ZIP_ID: parseString(row[8], "OCCUPYING_ZIP_ID"),
      LOWERED_STATUS_TS: parseTimestamp(row[9], "LOWERED_STATUS_TS"),
    };
  });
  return {
    queryId: typeof payload.query_id === "string" ? payload.query_id : null,
    rows,
  };
}
