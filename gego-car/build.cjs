// car-data.js ni qayta yasash: npm i --no-save three@0.160.0 three-mesh-bvh@0.7.3 playwright && node build.cjs 28
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const R=__dirname,N=__dirname+'/node_modules/';
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(u==='/'){r.setHeader('content-type','text/html');return r.end('<script type="importmap">{"imports":{"three":"/n/three/build/three.module.js","three/addons/":"/n/three/examples/jsm/","three-mesh-bvh":"/n/three-mesh-bvh/src/index.js"}}</script>')}
 let f=u.startsWith('/n/')?N+u.slice(3):path.join(R,u);if(!fs.existsSync(f)&&fs.existsSync(f+'.js'))f+='.js';if(!fs.existsSync(f)){console.log('404',u);r.writeHead(404);return r.end()}r.setHeader('content-type','text/javascript');r.end(fs.readFileSync(f))}).listen(0,async()=>{
 const b=await chromium.launch(),p=await b.newPage();p.setDefaultTimeout(200000);p.on('pageerror',e=>console.log('ERR',e.stack));p.on('console',m=>console.log(m.text().slice(0,300)));
 await p.goto(`http://localhost:${srv.address().port}/`);const t=Date.now();
 try{const r=await p.evaluate(async n=>{const {bake}=await import('/bake.js');const r=bake(n);let s='';for(let i=0;i<r.out.length;i+=32768)s+=String.fromCharCode(...r.out.subarray(i,i+32768));return{...r,out:btoa(s)}},+process.argv[2]||8);
 fs.writeFileSync(R+'/car-data.js','//'+require('zlib').gzipSync(Buffer.from(r.out,'base64'),{level:9}).toString('base64'));delete r.out;console.log(JSON.stringify(r),fs.statSync(R+'/car-data.js').size/1e6,'MB',(Date.now()-t)/1000,'s')}catch(e){console.log(e.stack.slice(0,1500))}
 await b.close();srv.close()});
