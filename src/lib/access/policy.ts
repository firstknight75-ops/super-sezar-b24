import type { AppUser, PermissionKey, Role } from "@/lib/dcb/types";
import type { Case } from "@/lib/cycle/domain";

export const ownersOnly: PermissionKey[] = ["pulse"];
export function isGrantable(role: Role, key: PermissionKey) {
  if (key === "users_admin" || key === "sources_admin") return role === "admin";
  if(key==="rules_admin")return role==="gm"||role==="admin";
  return !ownersOnly.includes(key) || role === "gm";
}

export const allowed = (user: AppUser, key: PermissionKey) =>
  user.active && isGrantable(user.role, key) && user.permissions.includes(key);

export const caseReadKeys: PermissionKey[] = [
  "pulse", "dashboard", "deviations", "approvals", "alerts", "tasks", "ask",
  "weekly", "customers", "pricing", "inventory", "collection",
];

export function assignedSales(user:AppUser,record:Case){
  return record.tasks.some(task=>task.role==="sales"&&(task.ownerId?task.ownerId===user.id:task.owner===user.username));
}
export function mayReadCase(user: AppUser, record: Case) {
  if(user.cities?.length&&!user.cities.includes(record.city))return false;
  if(user.role==="sales"&&!assignedSales(user,record))return false;
  return caseReadKeys.some(key => {
    if (!allowed(user, key)) return false;
    if (key === "inventory") return record.topic === "stock";
    if (key === "collection") return record.topic === "cash";
    if (key === "pricing") return record.topic === "offer" ||
      (user.role === "gm" && allowed(user, "approvals") && record.legacy?.approval === "AP-001");
    if (key === "alerts" || key === "deviations") return record.topic !== "offer";
    return true;
  });
}

export function canManage(actor: AppUser, target: AppUser) {
  return allowed(actor, "users_admin") && target.role !== "gm" && target.role !== "admin";
}
// Permissions (and the city scope that narrows them) are the app manager's to
// set for every account, the owner's included. Their own account is the one
// exception: widening it must never be a single account's own decision.
export function canGrantPermissions(actor: AppUser, target: AppUser) {
  return allowed(actor, "users_admin") && actor.id !== target.id;
}
// Only the owner holds the company pulse, and it is the door to strategy. The
// owner has no users_admin, so a revoked pulse could not be restored by them.
export const mayRevoke = (target: AppUser, key: PermissionKey) =>
  !(target.role === "gm" && ownersOnly.includes(key));
// A city scope closes the company-wide strategy to the owner (mayReadStrategy
// needs a full scope), so the owner's scope is never narrowed.
export const mayScopeCities = (target: AppUser, cities: string[]) =>
  !(target.role === "gm" && cities.length > 0);

// Strategy is company-wide. City-scoped users keep access to their regional KPI view.
export const mayReadStrategy=(user:AppUser)=>!user.cities?.length&&(allowed(user,"pulse")||allowed(user,"dashboard"));
export const mayEditStrategy=(user:AppUser)=>mayReadStrategy(user)&&user.role==="gm";

export const mayEditPortfolio=(user:AppUser)=>mayEditStrategy(user)||
  (mayReadStrategy(user)&&user.role==="commercial"&&allowed(user,"group"));

// خريطة الشركة: المدير العام يرى النطاق الكامل، والمدير التجاري يرى نطاقه المسموح فقط.
// التقييد يُطبَّق على الخادم قبل التجميع (انظر src/app/api/company-map/route.ts).
export const mayReadCompanyMap=(user:AppUser)=>user.active&&
  (user.role==="gm"||user.role==="commercial")&&(allowed(user,"pulse")||allowed(user,"dashboard"));
