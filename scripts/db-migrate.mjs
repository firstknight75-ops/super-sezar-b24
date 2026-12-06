// Applies db/migrations/*.sql in name order against DATABASE_URL.
// Run as: node --env-file=.env scripts/db-migrate.mjs
import {readdir,readFile} from "node:fs/promises";
import {join} from "node:path";
import pg from "pg";

const connectionString=process.env.DATABASE_URL;
if(!connectionString){
  console.error("DATABASE_URL is not set; add it to the git-ignored .env file first.");
  process.exit(1);
}
const directory=join(process.cwd(),"db","migrations");
const files=(await readdir(directory)).filter(name=>name.endsWith(".sql")).sort();
const client=new pg.Client({connectionString});
await client.connect();
try{
  for(const file of files){
    const sql=await readFile(join(directory,file),"utf8");
    await client.query("BEGIN");
    try{
      await client.query(sql);
      await client.query("COMMIT");
      console.log("applied "+file);
    }catch(error){
      await client.query("ROLLBACK");
      throw error;
    }
  }
  console.log(files.length+" migration(s) applied");
}finally{
  await client.end();
}
