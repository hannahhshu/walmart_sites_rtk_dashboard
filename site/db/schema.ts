import { integer, text, sqliteTable } from "drizzle-orm/sqlite-core";

export const dashboardEditorGrants = sqliteTable("dashboard_editor_grants", {
  email: text("email").primaryKey(),
  addedBy: text("added_by").notNull(),
  addedAt: integer("added_at").notNull(),
  active: integer("active").notNull().default(0),
});

export const towerOverrides = sqliteTable("tower_overrides", {
  towerId: text("tower_id").primaryKey(),
  lockCode: text("lock_code"),
  networkSwitch: text("network_switch"),
  rtkLocalIp: text("rtk_local_ip"),
  stationMacAddress: text("station_mac_address"),
  rtkComputerName: text("rtk_computer_name"),
  rtkStatus: text("rtk_status"),
  ntripStatus: text("ntrip_status"),
  surveyActivation: text("survey_activation"),
  updatedAt: text("updated_at").notNull(),
});

export const towerAlertMonitor = sqliteTable("tower_alert_monitor", {
  id: integer("id").primaryKey(),
  stateJson: text("state_json").notNull(),
  leaseUntil: integer("lease_until").notNull().default(0),
  leaseId: text("lease_id").notNull().default(""),
});

export const slackLockCodeMessages = sqliteTable("slack_lock_code_messages", {
  id: text("id").primaryKey(),
  towerId: text("tower_id").notNull(),
  channelId: text("channel_id").notNull(),
  parentTs: text("parent_ts").notNull(),
  codeMessageTs: text("code_message_ts"),
  createdAt: integer("created_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
  deletedAt: integer("deleted_at"),
  leaseUntil: integer("lease_until").notNull().default(0),
  leaseId: text("lease_id").notNull().default(""),
  lastError: text("last_error"),
});

export const slackLockCodeCleanup = sqliteTable("slack_lock_code_cleanup", {
  id: integer("id").primaryKey(),
  checkedAt: integer("checked_at").notNull(),
  lastError: text("last_error"),
});

export const towerLoweringThreads = sqliteTable("tower_lowering_threads", {
  parentTs: text("parent_ts").primaryKey(),
  towerId: text("tower_id").notNull(),
  channelId: text("channel_id").notNull(),
  createdAt: integer("created_at").notNull(),
  loweredAt: integer("lowered_at"),
  cancelledAt: integer("cancelled_at"),
});

export const towerSurveyFollowups = sqliteTable("tower_survey_followups", {
  id: text("id").primaryKey(),
  channelId: text("channel_id").notNull().default("C0C4DH5MTHB"),
  towerId: text("tower_id").notNull(),
  siteName: text("site_name").notNull(),
  parentTs: text("parent_ts").notNull(),
  reminderTs: text("reminder_ts").notNull(),
  remindedAt: integer("reminded_at").notNull(),
  dueAt: integer("due_at").notNull(),
  followupTs: text("followup_ts"),
  reminderText: text("reminder_text"),
  claimedBy: text("claimed_by"),
  claimedName: text("claimed_name"),
  claimedSlackId: text("claimed_slack_id"),
  claimedAt: integer("claimed_at"),
  claimNoticeTs: text("claim_notice_ts"),
  claimNoticeState: text("claim_notice_state"),
  completedBy: text("completed_by"),
  completedName: text("completed_name"),
  completedSlackId: text("completed_slack_id"),
  completedAt: integer("completed_at"),
  completionNoticeTs: text("completion_notice_ts"),
  completionNoticeState: text("completion_notice_state"),
});

export const towerNtripApprovals = sqliteTable("tower_ntrip_approvals", {
  parentTs: text("parent_ts").primaryKey(),
  id: text("id").notNull(),
  towerId: text("tower_id").notNull(),
  siteName: text("site_name").notNull(),
  requester: text("requester").notNull(),
  requesterEmail: text("requester_email"),
  createdAt: integer("created_at").notNull(),
  status: text("status").notNull().default("pending"),
  confirmedBy: text("confirmed_by"),
  confirmedAt: integer("confirmed_at"),
  cancelledBy: text("cancelled_by"),
  cancelledAt: integer("cancelled_at"),
});
