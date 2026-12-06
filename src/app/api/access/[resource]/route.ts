import { AccessError, accountList, bodyOf, changePassword, ensureAccounts, failed, login, logout,
  principal, requirePrincipal, respond, restoreOwnPermissions, updateAccounts } from "@/lib/access/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ resource: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const { resource } = await params;
    if (resource === "session") {
      ensureAccounts();
      return respond({ user: principal(request) });
    }
    if (resource === "users") {
      requirePrincipal(request, "users_admin");
      return respond(accountList());
    }
    throw new AccessError(404, "المسار غير متاح.");
  } catch (error) { return failed(error); }
}
export async function POST(request: Request, { params }: Context) {
  try {
    const { resource } = await params;
    const data = await bodyOf(request);
    if (resource === "login") return login(request, data);
    if (resource === "logout") return logout(request);
    if (resource === "password") return changePassword(request, data);
    if (resource === "permissions") return respond(restoreOwnPermissions(requirePrincipal(request)));
    if (resource === "users") return respond(updateAccounts(requirePrincipal(request, "users_admin"), data));
    throw new AccessError(404, "المسار غير متاح.");
  } catch (error) { return failed(error); }
}
