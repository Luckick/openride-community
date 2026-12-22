import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT,'public');
const zones = ['Harbor','Central Station','North Park','Market Square','Lakeside','Airport'];
const personas = [
  {id:'rider-a',name:'Maya',role:'rider',approved:true},
  {id:'rider-b',name:'Alex',role:'rider',approved:true},
  {id:'driver-a',name:'Sam',role:'driver',approved:true,vehicle:'Demo sedan · OR-021'},
  {id:'driver-b',name:'Jordan',role:'driver',approved:true,vehicle:'Demo hatchback · OR-035'},
  {id:'driver-c',name:'Taylor',role:'driver',approved:false,vehicle:'Demo hybrid · OR-047'},
  {id:'operator',name:'Community operator',role:'operator',approved:true}
];
const states = ['open','accepted','in_progress','completed','cancelled'];
const assets = {'/':'index.html','/index.html':'index.html','/app.js':'app.js','/style.css':'style.css','/manifest.webmanifest':'manifest.webmanifest','/icon.svg':'icon.svg'};
const mime = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',webmanifest:'application/manifest+json',svg:'image/svg+xml'};
class HttpError extends Error { constructor(status,message){super(message);this.status=status;} }
const fail=(status,msg)=>{throw new HttpError(status,msg)};
const money = (n) => Number.isInteger(n)&&n>=100&&n<=50000;
const now = () => new Date().toISOString();

export async function createApp({dbPath=join(ROOT,'data','openride.sqlite'), seed=true}={}){
  if(dbPath!==':memory:') await mkdir(dirname(dbPath),{recursive:true});
  const db=new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL,approved INTEGER NOT NULL,vehicle TEXT);
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS rides(
      id TEXT PRIMARY KEY,rider TEXT NOT NULL REFERENCES users(id),origin TEXT NOT NULL,destination TEXT NOT NULL,
      budget INTEGER NOT NULL,status TEXT NOT NULL,driver TEXT REFERENCES users(id),selected_offer TEXT,price INTEGER,
      created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS offers(
      id TEXT PRIMARY KEY,ride_id TEXT NOT NULL REFERENCES rides(id),driver TEXT NOT NULL REFERENCES users(id),
      price INTEGER NOT NULL,eta INTEGER NOT NULL,created_at TEXT NOT NULL,UNIQUE(ride_id,driver));
    CREATE TABLE IF NOT EXISTS reports(
      id TEXT PRIMARY KEY,ride_id TEXT NOT NULL REFERENCES rides(id),reporter TEXT NOT NULL REFERENCES users(id),
      reason TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT,action TEXT, target TEXT,created_at TEXT);
  `);
  const insertUser=db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?,?,?)');
  for(const u of personas) insertUser.run(u.id,u.name,u.role,+u.approved,u.vehicle??null);
  db.prepare("INSERT OR IGNORE INTO settings VALUES('region','demo')").run();
  if(seed && !db.prepare('SELECT COUNT(*) n FROM rides').get().n){
    const t=now();
    db.prepare("INSERT INTO rides VALUES(?,?,?,?,?,'open',NULL,NULL,NULL,?,?)").run('sample-01','rider-a','Harbor','Central Station',1200,t,t);
    db.prepare("INSERT INTO rides VALUES(?,?,?,?,?,'open',NULL,NULL,NULL,?,?)").run('sample-02','rider-b','North Park','Market Square',900,t,t);
    db.prepare('INSERT INTO offers VALUES(?,?,?,?,?,?)').run('sample-offer','sample-01','driver-a',1100,5,t);
  }

  const sessions=new Map(), clients=new Set();
  const user=(id)=>db.prepare('SELECT * FROM users WHERE id=?').get(id);
  const region=()=>db.prepare("SELECT value FROM settings WHERE key='region'").get().value;
  const rideBy=(id)=>db.prepare('SELECT * FROM rides WHERE id=?').get(id);
  const event=(actor,action,target)=>db.prepare('INSERT INTO events(actor,action,target,created_at) VALUES(?,?,?,?)').run(actor,action,target,now());
  const visibleRide=(r,u)=>u.role==='operator'||r.rider===u.id||r.driver===u.id||(u.role==='driver'&&u.approved&&r.status==='open');
  function snapshot(u){
    const rides=db.prepare('SELECT * FROM rides ORDER BY updated_at DESC').all().filter(r=>visibleRide(r,u));
    const populated=rides.map(r=>{
      const offers=db.prepare('SELECT o.*,u.name driver_name,u.vehicle FROM offers o JOIN users u ON o.driver=u.id WHERE ride_id=? ORDER BY price,created_at').all(r.id);
      return {...r,rider_name:user(r.rider)?.name,driver_name:r.driver?user(r.driver)?.name:null,
        offers:(u.role==='driver'?offers.filter(o=>o.driver===u.id):offers)};
    });
    return {mode:'simulation',region:region(),zones,user:u,rides:populated,
      ...(u.role==='operator'?{drivers:db.prepare("SELECT * FROM users WHERE role='driver'").all(),reports:db.prepare('SELECT * FROM reports ORDER BY created_at DESC').all(),events:db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 25').all()}: {})};
  }
  function broadcast(){ for(const c of clients){if(c.res.destroyed){clients.delete(c);continue;} c.res.write('event: update\ndata: {}\n\n');} }
  const ping=setInterval(()=>{for(const c of clients){if(!c.res.destroyed)c.res.write(': heartbeat\n\n');}},20000);ping.unref();
  function auth(req){const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];const s=token&&sessions.get(token);if(!s||s.exp<Date.now())fail(401,'Choose a demo persona first.');return user(s.id);}
  async function body(req){
    if(!req.headers['content-type']?.startsWith('application/json'))fail(415,'Expected application/json.');
    let n=0,parts=[];for await(const b of req){n+=b.length;if(n>16384)fail(413,'Request too large.');parts.push(b);}
    try{const x=JSON.parse(Buffer.concat(parts).toString());if(!x||typeof x!=='object'||Array.isArray(x))throw Error();return x;}catch{fail(400,'Invalid JSON object.');}
  }
  const assertRole=(u,role)=>{if(u.role!==role)fail(403,'This persona cannot perform this action.')};
  const assertDemo=()=>{if(region()!=='demo')fail(409,'Community is on hold; new matching is paused.')};
  function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
  function updated(res,data){broadcast();json(res,200,data);}
  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try{
      const path=new URL(req.url,'http://localhost').pathname, method=req.method;
      if(method==='GET' && assets[path]){
        const name=assets[path],data=await readFile(join(PUBLIC,name));
        res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-cache'});return res.end(data);
      }
      if(method==='GET'&&path==='/api/personas')return json(res,200,{personas,mode:'simulation'});
      if(method==='POST'&&path==='/api/session'){
        const {persona}=await body(req);if(!personas.some(p=>p.id===persona))fail(400,'Unknown demo persona.');
        for(const [k,s] of sessions)if(s.exp<Date.now())sessions.delete(k);
        if(sessions.size>=5000)fail(429,'Demo session capacity reached.');
        const token=randomBytes(32).toString('hex');sessions.set(token,{id:persona,exp:Date.now()+12*3600000});
        return json(res,200,{token,user:user(persona)});
      }
      if(path.startsWith('/api/')){
        const u=auth(req);
        if(method==='GET'&&path==='/api/state')return json(res,200,snapshot(u));
        if(method==='GET'&&path==='/api/events'){
          if(clients.size>=400)fail(429,'Live connection capacity reached.');
          res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});
          res.write('event: ready\ndata: {}\n\n');const c={res};clients.add(c);res.on('close',()=>clients.delete(c));return;
        }
        if(method==='POST'&&path==='/api/rides'){
          assertRole(u,'rider');assertDemo();const {origin,destination,budget}=await body(req);assertDemo();
          if(!zones.includes(origin)||!zones.includes(destination)||origin===destination||!money(budget))fail(400,'Use different demo zones and a budget of $1–$500.');
          const id=randomUUID(),t=now();
          db.prepare("INSERT INTO rides VALUES(?,?,?,?,?,'open',NULL,NULL,NULL,?,?)").run(id,u.id,origin,destination,budget,t,t);
          event(u.id,'ride_created',id);return updated(res,{id});
        }
        const rideMatch=path.match(/^\/api\/rides\/([a-zA-Z0-9-]+)\/(offer|accept|start|complete|cancel|report)$/);
        if(method==='POST'&&rideMatch){
          const [,id,action]=rideMatch, b=await body(req),r=rideBy(id);
          if(!r||!visibleRide(r,u))fail(404,'Ride not found.');
          if(action==='offer'){
            assertRole(u,'driver');assertDemo();if(!u.approved)fail(403,'Demo driver approval required.');
            if(r.status!=='open')fail(409,'This request is no longer open.');
            if(!money(b.price)||!Number.isInteger(b.eta)||b.eta<1||b.eta>180)fail(400,'Quote must be $1–$500; ETA 1–180 minutes.');
            db.prepare('INSERT INTO offers VALUES(?,?,?,?,?,?) ON CONFLICT(ride_id,driver) DO UPDATE SET price=excluded.price,eta=excluded.eta,created_at=excluded.created_at').run(randomUUID(),id,u.id,b.price,b.eta,now());
            db.prepare('UPDATE rides SET updated_at=? WHERE id=?').run(now(),id);
          }else if(action==='accept'){
            assertRole(u,'rider');assertDemo();if(r.rider!==u.id)fail(403,'Only the requesting rider can accept.');
            if(r.status!=='open')fail(409,'Request already closed.');
            const o=db.prepare('SELECT * FROM offers WHERE id=? AND ride_id=?').get(b.offerId||'',id);
            if(!o||!user(o.driver).approved)fail(400,'Offer is no longer available.');
            if(b.price!==o.price)fail(409,'Quote changed. Review the latest price.');
            if(db.prepare("SELECT 1 FROM rides WHERE driver=? AND status IN ('accepted','in_progress')").get(o.driver))fail(409,'Driver already has an active ride.');
            const result=db.prepare("UPDATE rides SET status='accepted',driver=?,selected_offer=?,price=?,updated_at=? WHERE id=? AND status='open'").run(o.driver,o.id,o.price,now(),id);
            if(!result.changes)fail(409,'Another update closed the ride.');
          }else if(action==='start'||action==='complete'){
            assertRole(u,'driver');if(r.driver!==u.id)fail(403,'Only the assigned driver can update this trip.');
            const from=action==='start'?'accepted':'in_progress',to=action==='start'?'in_progress':'completed';
            if(r.status!==from)fail(409,'Invalid trip transition.');
            db.prepare('UPDATE rides SET status=?,updated_at=? WHERE id=?').run(to,now(),id);
          }else if(action==='cancel'){
            if(r.rider!==u.id&&r.driver!==u.id&&u.role!=='operator')fail(403,'Only participants can cancel.');
            if(!['open','accepted'].includes(r.status))fail(409,'Trip cannot be cancelled in this state.');
            db.prepare("UPDATE rides SET status='cancelled',updated_at=? WHERE id=?").run(now(),id);
          }else if(action==='report'){
            if(r.rider!==u.id&&r.driver!==u.id)fail(403,'Only participants can report.');
            if(!['Safety concern','Incorrect information','No show','Other'].includes(b.reason))fail(400,'Select a report category.');
            db.prepare("INSERT INTO reports(id,ride_id,reporter,reason,status,created_at) VALUES(?,?,?,?,'open',?)").run(randomUUID(),id,u.id,b.reason,now());
          }
          event(u.id,action,id);return updated(res,{ok:true});
        }
        if(method==='POST'&&path==='/api/operator/region'){
          assertRole(u,'operator');const b=await body(req);if(!['demo','hold'].includes(b.state))fail(400,'Only simulation or hold mode exists.');
          db.prepare("UPDATE settings SET value=? WHERE key='region'").run(b.state);event(u.id,'region_'+b.state,'demo-region');return updated(res,{ok:true});
        }
        if(method==='POST'&&path==='/api/operator/driver'){
          assertRole(u,'operator');const {id,approved}=await body(req);if(user(id||'')?.role!=='driver'||typeof approved!=='boolean')fail(400,'Invalid demo driver.');
          db.prepare('UPDATE users SET approved=? WHERE id=?').run(+approved,id);event(u.id,approved?'driver_approved':'driver_suspended',id);return updated(res,{ok:true});
        }
        if(method==='POST'&&path==='/api/operator/report'){
          assertRole(u,'operator');const {id}=await body(req);const r=db.prepare("UPDATE reports SET status='resolved' WHERE id=? AND status='open'").run(id||'');if(!r.changes)fail(404,'Open report not found.');event(u.id,'report_resolved',id);return updated(res,{ok:true});
        }
      }
      fail(404,'Not found.');
    }catch(err){if(!res.headersSent){json(res,err.status||500,{error:err.status?err.message:'Unexpected server error.'});}else res.end();if(!err.status)console.error(err);}
  });
  return {server,db,async close(){clearInterval(ping);for(const c of clients)c.res.end();clients.clear();await new Promise(resolve=>server.close(resolve));db.close();}};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const app=await createApp({dbPath:process.env.DB_PATH||join(ROOT,'data','openride.sqlite')});
  const port=Number(process.env.PORT||3000),host=process.env.HOST||'127.0.0.1';
  app.server.listen(port,host,()=>console.log(`OpenRide simulation: http://${host}:${port}`));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await app.close();process.exit(0)});
}
