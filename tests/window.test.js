const assert = require('assert');
test('she picks the window you mean, and never a password app', async () => {
const R='../src/main/read/';const {Reader}=require(R+'reader');const {readCommand}=require(R+'words');
const bl=(t,y=100,k='p')=>({k,l:k==='h'?1:0,t,links:0,z:['main'],p:[1,2],n:'',y,h:40});
const long=(a)=>Array.from({length:6},(_,i)=>bl(`${a} Sentence number ${i} goes on for a while so that it is a real paragraph, with a comma and a stop.`,60+i*60));
const P={1:long('GitHub lets you create a pull request and merge the branch.'),2:[],3:long('Docker containers are listed here with their memory use.'),4:long('The zebra crossed the river near the volcano.'),5:long('Meeting with the design team on Tuesday at ten.')};
const song=[{t:'# Title',x:.262,y:.127,w:.04,h:.0144},{t:'Album',x:.59,y:.129,w:.02,h:.012},{t:'Gym Mix',x:.283,y:.078,w:.06,h:.0228},...['One Song','Two Song','Three Song'].flatMap((t,i)=>[{t,x:.31,y:.2+i*.06,w:.05,h:.0144},{t:'E Artist '+t[0],x:.31,y:.222+i*.06,w:.05,h:.0144}]),{t:'Recommended',x:.254,y:.5,w:.09,h:.02}];
const W=[{pid:1,owner:'Claude',name:'Claude',x:-1920,y:0,w:1920,h:1080},{pid:2,owner:'Spotify',name:'x',x:0,y:31,w:1792,h:1000},{pid:3,owner:'OrbStack',name:'OrbStack',x:2000,y:0,w:900,h:600},{pid:4,owner:'Brave Browser',name:'Nature',x:3000,y:0,w:900,h:800},{pid:5,owner:'Calendar',name:'Calendar',x:4000,y:0,w:900,h:800},{pid:6,owner:'Hidden',name:'Hidden',x:4000,y:0,w:900,h:800},{pid:7,owner:'1Password',name:'zebra vault',x:5000,y:0,w:900,h:800}];
await (async()=>{let bad=0;for(const [t,want] of [['can you read this',1],['what songs do I have in my Spotify playlist',2],['read my gym playlist',2],['can you read the docker containers',3],['read the part about the zebra',4],['read about the volcano please',4],['read my calendar',5],['read my emails',0],['read the merge branch text',1]]){
 let pid=0,says=null,asked=[];const v={speechEpoch:0,style:{speed:1},stopSpeaking(){this.speechEpoch++},make:()=>new Promise(()=>{}),send(){}};
 const h={ask:async(d,m={})=>{asked.push(d+(m.pid||''));if(d==='window')return{title:'',page:'',url:'',doc:'',web:m.pid===4};if(d==='blocks')return{blocks:P[m.pid]||[],images:[],nodes:(P[m.pid]||[]).length?500:14,height:800};if(d==='picture'){const p=m.piece||[0,0,1,1];return{lines:m.pid===2?song.map(l=>({...l,x:(l.x-p[0])/p[2],y:(l.y-p[1])/p[3],w:l.w/p[2],h:l.h/p[3]})):[]}}return{ok:true}}};
 const r=new Reader(v,h,{targets:async()=>W,changed(){},log(){},looking(){},show(){},ended(){},partEnded(){}});const c=readCommand(t,false);if(!c){console.log('not a read request',t);bad++;continue}
 const q=await r.start(c.want,c.src,t);const got=q.ok&&!q.says?r.pid:0;const ok=got===want&&!asked.some(a=>/7$/.test(a));if(!ok)bad++;if(!ok)console.log('WRONG',t,'->',got?W.find(w=>w.pid===got).owner+': '+r.lines[r.at].text.slice(0,50)+(got===2?' / '+r.lines.slice(1).map(l=>l.text).join(' '):''):JSON.stringify(q));r.stop()}
assert.equal(bad,0)})();
});
