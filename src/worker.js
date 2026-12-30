import { ackJob, claimNextJob, failJob } from "./queue/queue.service.js";

const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3000";

const INTERNAL_API_KEY =
  process.env.INTERNAL_API_KEY || "dev-only-internal-worker-key-change-in-prod";

const INTERNAL_HEADERS = {
  "Content-Type": "application/json",
  "x-internal-api-key": INTERNAL_API_KEY,
};

const POLL_INTERVAL_MS = 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function updateOrderStatusViaApi(orderId, status) {
  const res = await fetch(`${API_BASE_URL}/api/v1/orders/${orderId}/status`, {
    method: "PATCH",
    headers: INTERNAL_HEADERS,
    body: JSON.stringify({ status }),
  });

  if (!res.ok) {
    throw new Error(`API responded with ${res.status}`);
  }
}

async function processOrderJob(job) {
  const { orderId } = job.payload;

  console.log(
    `[WORKER] Processing Job #${job.id} (Order #${orderId}, Attempt ${job.attempts + 1}/${job.max_attempts})`,
  );

  // 1. Idempotency Check: التأكد إن الطلب ما اتعالجش قبل كده
  const checkRes = await fetch(`${API_BASE_URL}/api/v1/orders/${orderId}`, {
    headers: INTERNAL_HEADERS,
  });

  if (!checkRes.ok) {
    throw new Error(
      `Failed to fetch order #${orderId}: HTTP ${checkRes.status}`,
    );
  }

  const { data: order } = await checkRes.json();

  if (order.status === "SHIPPED" || order.status === "DELIVERED") {
    console.log(
      `[WORKER] Idempotency skip: Order #${orderId} is already ${order.status}`,
    );
    return;
  }

  // 2. تحديث الحالة إلى PROCESSING (هيظهر فوراً في WebSocket)
  await updateOrderStatusViaApi(orderId, "PROCESSING");

  // 3. محاكاة الشغل التقيل (توليد فاتورة PDF + إرسال إيميل تأكيد)
  console.log(
    `[WORKER] Generating PDF invoice & sending email for Order #${orderId}...`,
  );

  await sleep(3000);

  // 4. تحديث الحالة إلى SHIPPED
  await updateOrderStatusViaApi(orderId, "SHIPPED");

  console.log(`[WORKER] Invoice sent & Order #${orderId} marked as SHIPPED`);
}

let isBusy = false;

async function pollQueue() {
  if (isBusy) return;

  const job = claimNextJob();
  if (!job) return;

  isBusy = true;

  try {
    if (job.type === "FULFILL_ORDER") {
      await processOrderJob(job);
    }

    ackJob(job.id);
    console.log(`[WORKER] ACK Job #${job.id} -> COMPLETED\n`);
  } catch (err) {
    const result = failJob(job.id, err.message);

    if (result?.status === "DEAD_LETTER") {
      console.error(
        `[WORKER] Job #${job.id} failed (${result.attempts}/${result.maxAttempts}) -> MOVED TO DEAD_LETTER QUEUE (${err.message})\n`,
      );
    } else {
      console.warn(
        `[WORKER] Job #${job.id} failed (${result.attempts}/${result.maxAttempts}) -> RETRY scheduled (${err.message})\n`,
      );
    }
  } finally {
    isBusy = false;
  }
}

console.log(
  `[WORKER] Started. Polling SQLite queue every ${POLL_INTERVAL_MS}ms...`,
);

setInterval(pollQueue, POLL_INTERVAL_MS);
