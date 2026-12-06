import { CycleError } from "@/lib/cycle/actions";
import { failed, requirePrincipal, respond } from "@/lib/access/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  if (process.env.SEZAR_TEST_MODE !== "1") return respond({ error: "غير متاح." }, 404);
  const type = new URL(request.url).searchParams.get("type");
  try {
    if (type === "program") throw new Error("intentional programming error");
    if (type === "busy") {
      const err = new Error("database is locked") as Error & { errcode: number; errstr: string };
      err.errcode = 5;
      err.errstr = "database is locked";
      throw err;
    }
    if (type === "cycle") throw new CycleError(422, "رسالة CycleError اختبار.");
    if (type === "access") requirePrincipal(request);
    return respond({ ok: true });
  } catch (error) {
    return failed(error);
  }
}
