/* Dedicated module worker. CDN runtime and model only loaded on explicit request. */
const RUNTIME='https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.79/+esm';
let engine=null,busy=false;
self.onmessage=async({data:m})=>{if(busy)return;busy=true;const id=m.id;const send=(type,value)=>self.postMessage({id,type,value});try{
 if(m.type==='load'){
  if(!navigator.gpu)throw Error('Không có WebGPU trong worker.');
  const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw Error('Không tìm thấy GPU phù hợp.');if(!adapter.features.has('shader-f16'))throw Error('GPU không hỗ trợ shader-f16.');
  const lib=await import(RUNTIME);const model=lib.prebuiltAppConfig.model_list.find(x=>x.model_id===m.model);if(!model)throw Error('Mô hình không có trong runtime đã chọn.');
  engine=await lib.CreateMLCEngine(model.model_id,{initProgressCallback:r=>send('progress',{progress:r.progress,text:r.text})},{context_window_size:1024});send('ready',model.model_id);
 }else if(m.type==='ask'){
  if(!engine)throw Error('Chưa nạp mô hình.');const r=await engine.chat.completions.create({messages:m.messages,temperature:0.2,max_tokens:160,stream:false});const answer=r.choices?.[0]?.message?.content;if(typeof answer!=='string'||!answer.trim())throw Error('Mô hình không trả lời.');send('answer',answer.slice(0,2500));
 }else throw Error('Lệnh không hợp lệ.');
}catch(e){send('error',String(e?.message||e).slice(0,300))}finally{busy=false}};
