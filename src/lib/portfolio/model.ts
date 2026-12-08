import {z} from "zod";
import {daysFrom} from "../cycle/domain";

const id=z.string().uuid();
const optionalId=id.nullable();
const title=z.string().trim().min(1).max(180);
const note=z.string().trim().min(3).max(800);
const number=z.number().finite().min(-1e13).max(1e13);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v))&&daysFrom(v,0)===v);
export const widgets=["strategy","execution","governance","value"] as const;
export const portfolioCommand=z.discriminatedUnion("action",[
  z.object({action:z.literal("unit"),id:id.optional(),name:title,parent:optionalId}),
  z.object({action:z.literal("role-unit"),role:id,unit:optionalId}),
  z.object({action:z.literal("plan"),work:id,parent:optionalId,unit:optionalId,start:day.nullable(),due:day.nullable()}),
  z.object({action:z.literal("activity"),id:id.optional(),work:id,label:title,kind:z.enum(["activity","milestone"]),due:day,role:optionalId}),
  z.object({action:z.literal("progress"),id,state:z.enum(["pending","active","done"]),proof:z.string().trim().max(800)}),
  z.object({action:z.literal("link"),before:id,after:id,why:note}),
  z.object({action:z.literal("unlink"),before:id,after:id}),
  z.object({action:z.literal("benefit"),id:id.optional(),work:id,label:title,unit:title,due:day,baseline:number,target:number,direction:z.enum(["increase","decrease"])}),
  z.object({action:z.literal("reading"),id,kind:z.enum(["metric","benefit"]),day,actual:number,reference:note}),
  z.object({action:z.literal("seen"),alert:z.string().trim().min(1).max(180)}),
  z.object({action:z.literal("dashboard"),view:z.enum(["board","exec"]),unit:optionalId,widgets:z.array(z.enum(widgets)).min(1).max(4)}),
]);
export type PortfolioCommand=z.infer<typeof portfolioCommand>;
