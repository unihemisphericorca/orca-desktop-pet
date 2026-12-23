// what both models write for many ways of saying her name, alone and with a command, loud and soft, in a quiet room
const WAV=require('os').tmpdir()+'/orca-voice-tests/';require('fs').mkdirSync(WAV,{recursive:true});process.env.VO=process.env.VO||'Samantha';
const R=__dirname+'/../../';const sherpa=require(R+'node_modules/sherpa-onnx-node'),cp=require('child_process'),fs=require('fs');const {paths}=require(R+'src/main/voice/files');const P=paths(process.env.HOME+'/Library/Application Support/Orca Pet/voice');const {called}=require(R+'src/main/voice/wake-words');
const mk=a=>new sherpa.OfflineRecognizer({featConfig:{sampleRate:16000,featureDim:80},modelConfig:{transducer:{encoder:a.encoder,decoder:a.decoder,joiner:a.joiner},tokens:a.tokens,numThreads:2,provider:'cpu',debug:0,modelType:'nemo_transducer'}});
const sm=mk(P.asr),lg=mk(P.asrLarge),hear=(m,x)=>{const s=m.createStream();s.acceptWaveform({sampleRate:16000,samples:x});m.decode(s);return m.getResult(s).text.trim()};
const F=WAV+'s'+process.pid+'.wav',out=[];
for(const vo of process.env.VO.split(','))for(const t of ['Orca','Orka','Orga','Okah','Awka','Ohka','Oka','Orcah','Awga','Okka','Orca, stop reading','Okah, can you read this','Awka, what is this'])for(const g of [1,.08]){cp.execFileSync('say',['-v',vo,'-o',F,'--data-format=LEI16@16000',t]);const u=sherpa.readWave(F,false).samples,x=new Float32Array(u.length+16000);for(let i=0;i<x.length;i++)x[i]=(Math.random()-.5)*.003+(i>=8000&&i<8000+u.length?u[i-8000]*g:0);
 const a=hear(sm,x),b=hear(lg,x);const yes=called(a)!==null||(called(a,{loose:true})!==null&&called(b)!==null);out.push({vo,t,g,a,b,yes})}
fs.rmSync(F);fs.writeFileSync(WAV+'spell_'+process.env.VO.split(',')[0]+'.json',JSON.stringify(out));
