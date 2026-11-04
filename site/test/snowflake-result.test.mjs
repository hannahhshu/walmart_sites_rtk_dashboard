import assert from "node:assert/strict";
import test from "node:test";
import { decodeRtkDockZipRows } from "../lib/snowflake-result.ts";

const columns = [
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
];

function response(row, numRows = 1) {
  return {
    content: [{
      type: "text",
      text: JSON.stringify({
        query_id: "query-1",
        result_set: {
          data: [row],
          resultSetMetaData: {
            numRows,
            rowType: columns.map((name) => ({ name })),
          },
        },
      }),
    }],
  };
}

test("decodes the Snowflake Sites envelope into dashboard cell types", () => {
  const decoded = decodeRtkDockZipRows(response([
    "Walmart - Store 1",
    "tower-1",
    '["polaris rtk","zip rtk"]',
    "dock-1",
    "zip-1",
    "2026-10-12 17:30:00.000",
    "true",
    "AUTO",
    "",
    "1791827999.295000064",
  ]));

  assert.equal(decoded.queryId, "query-1");
  assert.deepEqual(decoded.rows[0], {
    SITE_NAME: "Walmart - Store 1",
    TOWER_ID: "tower-1",
    TOWER_RTK_TAGS: ["polaris rtk", "zip rtk"],
    DOCK_ID: "dock-1",
    ZIP_ID: "zip-1",
    ZIP_LAST_SEEN_UTC: "2026-10-12T17:30:00.000Z",
    IS_LOWERED: true,
    DOCK_OPS_MODE: "AUTO",
    OCCUPYING_ZIP_ID: null,
    LOWERED_STATUS_TS: new Date(1791827999.295000064 * 1000).toISOString(),
  });
});

test("rejects malformed or partial responses instead of returning empty rows", () => {
  assert.throws(
    () => decodeRtkDockZipRows(response([
      "Walmart - Store 1", "tower-1", "not-json", "", "", "", "", "", "", "",
    ])),
    /TOWER_RTK_TAGS/,
  );
  assert.throws(
    () => decodeRtkDockZipRows(response([
      "Walmart - Store 1", "tower-1", "[]", "", "", "", "", "", "", "",
    ], 2)),
    /incomplete Snowflake result shape/,
  );
});
