import {DatabaseSync} from "node:sqlite";
import {existsSync} from "node:fs";
import {isAbsolute} from "node:path";

const [command,username]=process.argv.slice(2);
const path=process.env.SEZAR_ACCOUNTS_DB;
if(!path||!isAbsolute(path)||!existsSync(path)||
  !["reset-mfa","revoke-sessions"].includes(command)||(command==="reset-mfa"&&!username)){
  throw new Error("Usage with SEZAR_ACCOUNTS_DB: security-admin.mjs reset-mfa <username> | revoke-sessions [username]");
}
const db=new DatabaseSync(path);
try{
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; BEGIN IMMEDIATE");
  const user=username?db.prepare("SELECT id,role,username FROM accounts WHERE username=?").get(username.toLowerCase()):null;
  if(username&&!user)throw new Error("Account not found.");
  if(command==="reset-mfa"){
    if(!["gm","admin"].includes(user.role))throw new Error("MFA reset is only available for a privileged account.");
    for(const table of ["mfa_enrollment","mfa_recovery","account_mfa"])
      db.prepare(`DELETE FROM ${table} WHERE account=?`).run(user.id);
  }
  const changed=user?db.prepare("DELETE FROM sessions WHERE account=?").run(user.id):db.prepare("DELETE FROM sessions").run();
  db.prepare("INSERT INTO account_audit(actor,target,action,at) VALUES(?,?,?,?)")
    .run("host-operator",user?.username||"*",command,new Date().toISOString());
  db.exec("COMMIT");
  console.log(JSON.stringify({operation:command,revoked:changed.changes}));
}catch(error){db.exec("ROLLBACK");throw error;}
finally{db.close();}
