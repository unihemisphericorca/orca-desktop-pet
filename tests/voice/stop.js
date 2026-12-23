// "Orca" (pause) "stop reading", spoken by a computer voice over her reading, through the real ears and the real decision
const WAV=require('os').tmpdir()+'/orca-voice-tests/';require('fs').mkdirSync(WAV,{recursive:true});process.env.VO=process.env.VO||'Samantha';
const NEW=__dirname+'/../../',old=false,R=NEW;
const sherpa=require(NEW+'node_modules/sherpa-onnx-node'),cp=require('child_process'),fs=require('fs');const {Voice}=require(R+'src/main/voice/voice');
const {called}=require(R+'src/main/voice/wake-words'),{hush,yoursOnly,nod,control}=require(R+'src/main/voice/turns'),{readCommand}=require(R+'src/main/read/words');const meant=old?null:require(R+'src/main/voice/meant').meant;
const F=WAV+'e'+process.pid+'.wav',say=(v,t)=>{cp.execFileSync('say',['-v',v,'-o',F,'--data-format=LEI16@16000',t]);return sherpa.readWave(F,false).samples},w=ms=>new Promise(r=>setTimeout(r,ms));
const S1='Open the merge page for this branch. At the top it should say base, master. Click create pull request. The title is already filled in, so you can leave everything as it is.';const ST=say('Samantha',S1);
let low=false,c=null,state='reading',res='';const v=new Voice(process.env.HOME+'/Library/Application Support/Orca Pet/voice',()=>{},(ch,p)=>{if(ch==='voice-lower')low=p});
const ear=()=>v.openEar({name:true,busy:state==='reading',any:false,saying:state==='reading'?S1:''}),carry=()=>{res+=' [carried on]';state='reading';ear()};
const act=t=>{if(hush(t)){state='off';res+=' STOPPED'}else res+=' heard "'+t+'"'};
v.isCommand=t=>{const x=called(t)===null?t:called(t);return hush(x)||(readCommand(x,true)||{loose:true}).loose!==true};
v.onCaught=m=>{if(state!=='reading')return;c={kind:'name',sure:m.sure,clean:m.clean,text:m.text,saying:m.saying};state='paused';v.startListening(m.samples,4000)};
const decide=t=>{const k=c;c=null;if(!k)return act(t);
 if(!old){const m=meant(t,k,true);if(m.wait&&k.again)return act(t);if(m.wait){if(!k.sure)return carry();c={...k,clean:true,again:true};v.startListening();return}if(m.no)return carry();return act(m.go)}
 const n=called(t,{busy:!!k.saying,saying:k.saying});if(n===null&&k.saying)t=yoursOnly(t,k.saying)||yoursOnly(k.text,k.saying);if(n!==null){if(/\p{L}{2,}/u.test(n))return act(n);v.startListening();return}
 if(!k.sure){if(hush(t)||readCommand(t,true))return act(t);return carry()}const more=called(k.text)||(t.split(/\s+/).length>4?t:'');if(more)return act(more);v.startListening()};
v.onHeard=decide;v.onSilent=()=>{const k=c;c=null;if(!k)return;const more=called(k.text,{busy:true,saying:k.saying});if(more)return decide(more);if(k.sure){v.startListening();return}carry()};
(async()=>{const NS=require(NEW+'src/main/voice/name-sound'),V1=process.env.VO.split(',')[0];const mine=NS.learn([150,170,185,205,230].map(r=>{cp.execFileSync('say',['-v',V1,'-r',''+r,'-o',F,'--data-format=LEI16@16000','Orca.']);return NS.word(sherpa.readWave(F,false).samples).rows}));v.mySound=()=>mine;v.openEar({name:true});await w(8000);v.closeEar();await w(200);let ok=0,n=0;
 for(const vo of process.env.VO.split(','))for(const [a,gap] of [['Orca.',.3],['Orca.',1.2],['Orca.',2.5]]){const A=say(vo,a),B=say(vo,process.env.CMD||'Stop reading.');const user=new Float32Array(A.length+Math.round(gap*16000)+B.length);user.set(A);user.set(B,A.length+Math.round(gap*16000));
  state='reading';res='';c=null;low=false;v.lowGap=v.noLow=0;ear();const off=32000,N=off+user.length+16000*3.5,t0=Date.now();
  for(let i=0;i<N;i+=2048){const x=new Float32Array(2048),talk=state==='reading',g=low?.45:1;let her=0;if(talk){for(let j=0;j<2048;j++){const s=(ST[(i+j)%ST.length]||0)*g;her+=s*s;x[j]=s*.02}her=Math.sqrt(her/2048)}const keep=Math.max(.15,Math.min(1,1-her/.12*.85));for(let j=0;j<2048;j++){const k=i+j;if(k>=off&&k<off+user.length)x[j]+=user[k-off]*(talk?keep:1);x[j]+=(Math.random()-.5)*.002}v.audio(x);const d=t0+(i+2048)/16-Date.now();if(d>0)await w(d);if(state==='off')break}
  n++;const good=process.env.WANT?new RegExp(process.env.WANT,'i').test(res):state==='off';if(good)ok++;console.log(good?'ok   ':'WRONG',vo,'pause',gap+'s',res);if(v.listening)v.stopListening();v.asr&&v.asr.postMessage({type:'finish'});v.closeEar();v.maybe=null;await w(300)}
 console.log('stopped',ok+'/'+n);v.shutdown();fs.rmSync(F);process.exit()})();
