import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readdirSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const migrations=fileURLToPath(new URL('../drizzle/',import.meta.url));
export class Statement {
 constructor(db,sql,args=[]){this.db=db;this.sql=sql;this.args=args;}
 bind(...args){return new Statement(this.db,this.sql,args);}
 first(){return this.db.prepare(this.sql).get(...this.args);}
 all(){return {results:this.db.prepare(this.sql).all(...this.args)};}
 run(){const r=this.db.prepare(this.sql).run(...this.args);return {meta:{changes:r.changes},success:true};}
}
export function openDatabase(filename=process.env.SAFARI_DB||'data/safari.sqlite'){
 if(filename!==':memory:')mkdirSync(dirname(resolve(filename)),{recursive:true,mode:0o700});
 const sqlite=new DatabaseSync(filename);
 sqlite.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
 for(const name of readdirSync(migrations).filter(n=>n.endsWith('.sql')).sort()){
  if(sqlite.prepare('SELECT name FROM schema_migrations WHERE name=?').get(name))continue;
  sqlite.exec('BEGIN IMMEDIATE');
  try{sqlite.exec(readFileSync(resolve(migrations,name),'utf8'));sqlite.prepare('INSERT INTO schema_migrations(name) VALUES(?)').run(name);sqlite.exec('COMMIT');}
  catch(error){sqlite.exec('ROLLBACK');throw error;}
 }
 return {sqlite,prepare:sql=>new Statement(sqlite,sql),batch:async arr=>{sqlite.exec('BEGIN IMMEDIATE');try{const r=arr.map(x=>x.run());sqlite.exec('COMMIT');return r;}catch(e){sqlite.exec('ROLLBACK');throw e;}},close:()=>sqlite.close()};
}
