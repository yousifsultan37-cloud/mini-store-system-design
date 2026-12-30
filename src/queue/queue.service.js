import db from "../db/database.js";

// Producer: إضافة مهمة جديدة للطابور
export function enqueueJob(type, payload, maxAttempts = 3) {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO jobs (type, payload, status, attempts, max_attempts, created_at, updated_at)
       VALUES (?, ?, 'PENDING', 0, ?, ?, ?)`,
    )
    .run(type, JSON.stringify(payload), maxAttempts, now, now);

  return Number(result.lastInsertRowid);
}

// Consumer: سحب أقدم مهمة متاحة بشكل آمن (FIFO) لمنع سحبها مرتين لو شغّلت أكتر من Worker
export function claimNextJob() {
  db.exec("BEGIN IMMEDIATE");
  try {
    const job = db
      .prepare(
        `SELECT * FROM jobs WHERE status = 'PENDING' ORDER BY id ASC LIMIT 1`,
      )
      .get();

    if (!job) {
      db.exec("COMMIT");
      return null;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE jobs SET status = 'PROCESSING', updated_at = ? WHERE id = ?`,
    ).run(now, job.id);

    db.exec("COMMIT");
    return { ...job, payload: JSON.parse(job.payload) };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// ACK: تأكيد إتمام المهمة بنجاح
export function ackJob(id) {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE jobs SET status = 'COMPLETED', updated_at = ? WHERE id = ?`,
  ).run(now, id);
}

// Retry / DLQ: عند الفشل نعيد المحاولة، ولو وصلت للحد الأقصى ننقلها للـ Dead Letter Queue
export function failJob(id, errorMessage) {
  const job = db
    .prepare("SELECT attempts, max_attempts FROM jobs WHERE id = ?")
    .get(id);
  if (!job) return null;

  const nextAttempts = job.attempts + 1;
  const nextStatus =
    nextAttempts >= job.max_attempts ? "DEAD_LETTER" : "PENDING";
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE jobs
     SET attempts = ?, status = ?, last_error = ?, updated_at = ?
     WHERE id = ?`,
  ).run(nextAttempts, nextStatus, errorMessage, now, id);

  return {
    attempts: nextAttempts,
    maxAttempts: job.max_attempts,
    status: nextStatus,
  };
}
