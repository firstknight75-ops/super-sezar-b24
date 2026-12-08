import {timingSafeEqual} from "node:crypto";
import {respond,traceRequest} from "@/lib/access/server";
import {sweepOverdueNow} from "@/lib/cycle/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Scheduled trigger for overdue notices. Reading a screen also sweeps, but the
// notice and its escalation must arrive even when nobody opens one, so the
// deployment's cron calls this with its own token. The sweep keeps one row per
// task and writes each escalation level once, so a retry or an overlapping run
// cannot duplicate a notice or a decision-log entry.
function authorized(request: Request) {
  const expected = process.env.SEZAR_OVERDUE_TOKEN ?? "";
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || !given) return false;
  const a = Buffer.from(expected), b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function GET(request: Request) {
  traceRequest(request);
  if (!authorized(request)) return respond({error: "مفتاح التشغيل المجدول غير صحيح."}, 401);
  try {
    return respond({swept: true, ...sweepOverdueNow()});
  } catch (error) {
    console.error("Overdue sweep failed:", error);
    return respond({error: "تعذّر تشغيل فحص المتأخرات."}, 503);
  }
}
