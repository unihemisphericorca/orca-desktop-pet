// real ears: teach her with five takes, then call her in many ways; and talk normally to see false calls. Spoken by one computer voice
const WAV=require('os').tmpdir()+'/orca-voice-tests/';require('fs').mkdirSync(WAV,{recursive:true});process.env.VO=process.env.VO||'Samantha';
const N=__dirname+'/../../',sherpa=require(N+'node_modules/sherpa-onnx-node'),cp=require('child_process'),fs=require('fs'),crypto=require('crypto'),os=require('os');const {Voice}=require(N+'src/main/voice/voice');
const vo=process.env.VO,nm=process.env.NM||'Okah',w=ms=>new Promise(r=>setTimeout(r,ms));
const say=(t,r=180)=>{const f=WAV+crypto.createHash('md5').update(vo+t+r).digest('hex')+'.wav';if(!fs.existsSync(f))cp.execFileSync('say',['-v',vo,'-r',''+r,'-o',f,'--data-format=LEI16@16000',t]);return sherpa.readWave(f,false).samples};
const d=fs.mkdtempSync(os.tmpdir()+'/orcat');fs.symlinkSync(process.env.HOME+'/Library/Application Support/Orca Pet/voice',d+'/voice');
const v=new Voice(d+'/voice',()=>{},()=>{});let ev=null;v.onCaught=m=>{ev=m};let learned=null;v.onTaught=(n,ok)=>{if(n===5)learned=ok};
async function play(u,g,tail=1.1){const n=Math.ceil((u.length+16000*(tail+.4))/2048);const st=Date.now();const speed=2.5;for(let i=0;i<n;i++){const x=new Float32Array(2048);for(let j=0;j<2048;j++){const k=i*2048+j-6400;x[j]=(Math.random()-.5)*.003+(k>=0&&k<u.length?u[k]*g:0)}v.audio(x);const due=st+(i+1)*128/speed-Date.now();if(due>0)await w(due);if(ev)break}}
const ear=()=>v.openEar({name:true,busy:false,any:false,saying:''});
(async()=>{ear();await w(7000);v.teach(true);for(const r of [150,170,185,205,230])await play(say(nm+'.',r),.6);await w(500);console.log('##',vo,nm,'learned',learned,(v.mySound()||{}).usual);
 let ok=0,n=0,miss=[],by=0;for(const [t,r,g] of [['.',160,1],['.',195,.4],['!',215,.12],['.',178,.05],[', stop reading.',180,.5],[', can you read this?',190,.12],[', what is this?',170,.06]]){v.closeEar();ear();ev=null;await play(say(nm+t,r),g);await w(500);n++;if(ev){ok++;if(ev.clean)by++}else miss.push(nm+t+g)}
 console.log('  called',ok+'/'+n,'by sound',by,'missed',miss.join(' '));let f=[],k=0;for(const t of (process.env.NEG||'Okay.|Okay, thanks for coming.|Walker is waiting outside.|Or we can go later.|Oh no, not again.|All good here.|August was very warm.|I need a new car today.|Coffee?|Hello there.|Our car is outside.').split('|')){v.closeEar();ear();ev=null;await play(say(t),.5,.8);await w(300);k++;if(ev)f.push(t+(ev.clean?'(sound)':'(text)'))}
 console.log('  false calls',f.length+'/'+k,f.join(' '));v.shutdown();process.exit()})();
