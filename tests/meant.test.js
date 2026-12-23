const assert = require('assert');
test('what you meant after calling her, stop above all', async () => {
const {meant}=require('../src/main/voice/meant');let bad=0;
const U={kind:'name',sure:false,text:'Okay.',saying:'The network layer moves packets.'},S={...U,sure:true,text:'Orca'},W={...U,waited:true};
for(const [h,c,w] of [['Okay.',U,'wait'],['Orca.',U,'wait'],['Orca.',S,'wait'],['Okay.',S,'wait'],['Okay. Stop reading.',U,'stop'],['Okay. Stop reading.',S,'stop'],['Or cut, stop reading.',U,'stop'],['Orca, stop reading.',U,'stop'],['Stop reading.',W,'stop'],['Stop reading.',S,'stop'],['Stop reading, stop reading.',W,'stop'],['Top reading.',W,'stop'],['Stop the reading please.',W,'stop'],['Orca, stop reading please.',S,'stop'],['Can you stop reading?',W,'stop'],['Pause.',W,'Pause'],['Okay.',W,'no'],['Yeah I told him about dinner.',U,'no'],["Don't stop now we are late",W,'no'],['The bus stop is there',W,'no'],['Okay, what does that mean?',U,'what does'],['Poker, can you read this?',S,''],['Orca, what is a router?',S,'what is a router'],['Skip to the next part',W,'Skip'],['The network layer moves',U,'no?']]){const r=meant(h,c,true),g=r.wait?'wait':r.no?'no':r.go;const ok=w.endsWith('?')||g.toLowerCase().startsWith(w.toLowerCase());if(!ok)bad++;if(!ok)console.log('WRONG',h,c.sure?'(sure)':c.waited?'(waited)':'(unsure)','->',g)}
assert.equal(bad,0);
});
