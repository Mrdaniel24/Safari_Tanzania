import {openDatabase} from '../server/db.mjs';
import {createAccount} from '../server/auth.mjs';
const email=process.argv[2],password=process.env.SAFARI_ADMIN_PASSWORD;
if(!email||!password){console.error('Set SAFARI_ADMIN_PASSWORD (minimum 12 characters) and run: npm run admin -- you@example.com');process.exit(1);}
const db=openDatabase();
try{const account=await createAccount(db,email,password,{verified:true,admin:true});console.log('Platform administrator created: '+account.email);}
catch(e){console.error('Administrator not created:',e.message);process.exitCode=1;}finally{db.close();}
