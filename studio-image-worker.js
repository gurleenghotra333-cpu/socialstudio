// Local text-to-image inference. The only network downloads are public model assets.
let model,processor,safety,initialized=false,busy=false;
const send=(type,fields={})=>self.postMessage({type,...fields});
const modelId='onnx-community/Janus-Pro-1B-ONNX';
const approvedLabels=['a landscape or nature scene','a building or interior','an everyday object or product','flowers or plants','a meal or beverage without alcohol','an abstract or geometric artwork','an animal','a vehicle or travel destination'];
const restrictedLabels=['a person or human body','explicit or sexual content','graphic injury or violence','weapons or dangerous activity','alcohol, tobacco or illicit substances','medical or disturbing imagery'];
let tf;
function progress(p){
  if(p?.status==='progress'&&Number.isFinite(p.loaded)&&Number.isFinite(p.total)){
    send('loading',{file:String(p.file||'model file'),loaded:p.loaded,total:p.total});
  }else if(p?.status==='initiate')send('status',{text:'Preparing model files…'});
}
async function init(){
  if(initialized){send('ready');return}
  if(busy)return;
  busy=true;
  try{
    const adapter=await navigator.gpu?.requestAdapter();
    if(!adapter)throw new Error('WebGPU is unavailable.');
    const half=adapter.features.has('shader-f16');
    send('status',{text:'Loading the image-generation runtime…'});
    tf=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
    tf.env.allowLocalModels=false;tf.env.useBrowserCache=true;
    if(tf.env.backends?.onnx?.wasm)tf.env.backends.onnx.wasm.numThreads=1;
    const device={prepare_inputs_embeds:'wasm',language_model:'webgpu',lm_head:'webgpu',gen_head:'webgpu',gen_img_embeds:'webgpu',image_decode:'webgpu'};
    const dtype={prepare_inputs_embeds:half?'q4':'fp32',language_model:half?'q4f16':'q4',lm_head:half?'fp16':'fp32',gen_head:half?'fp16':'fp32',gen_img_embeds:half?'fp16':'fp32',image_decode:'fp32'};
    processor=await tf.AutoProcessor.from_pretrained(modelId,{progress_callback:progress});
    model=await tf.MultiModalityCausalLM.from_pretrained(modelId,{device,dtype,progress_callback:progress});
    send('status',{text:'Preparing local image review model…'});
    safety=await tf.pipeline('zero-shot-image-classification','Xenova/clip-vit-base-patch32',{device:'wasm',dtype:'q8',progress_callback:progress});
    initialized=true;
    send('ready',{precision:half?'Optimized GPU':'Standard GPU'});
  }catch(e){send('failure',{text:'Could not load the image model. Check Wi-Fi, browser GPU compatibility, available memory and storage. '+(String(e?.message||'').includes('WebGPU')?'WebGPU is required.':'')})}
  finally{busy=false}
}
function scopeSafe(prompt){
  if(typeof prompt!=='string'||prompt.length<5||prompt.length>1000)return false;
  return !/\b(?:people|person|human body|portrait of|selfie|model wearing|face of|child|children|teen|teenager|boy|girl|man|woman|nude|nudity|sexual|sexy|erotic|explicit|porn|lingerie|underwear|bikini|swimsuit|gore|blood|violence|weapon|gun|knife|explosive|alcohol|beer|wine|vodka|whisky|whiskey|cannabis|marijuana|tobacco|vape|cigarette|gambling|casino|self.harm|suicide|body transformation|weight loss|thinspo|deepfake|celebrity|logo of|trademark|copyrighted character)\b/i.test(prompt);
}
async function generate(data){
  if(!initialized||!model||!safety){send('failure',{text:'Load the image model first.'});return}
  if(busy)return;
  if(!scopeSafe(data.prompt)){send('failure',{text:'Choose a prompt focused on landscapes, interiors, objects, food, plants, vehicles, animals or abstract art.'});return}
  busy=true;
  const count=Math.max(1,Math.min(12,Number(data.count)||1));let made=0,withheld=0;
  try{
    const total=processor.num_image_tokens;
    if(!Number.isFinite(total)||total<1)throw Error('Missing image token configuration');
    for(let i=0;i<count;i++){
      send('generation',{index:i+1,count,pct:0});
      const inputs=await processor([{role:'<|User|>',content:data.prompt}],{chat_template:'text_to_image'});
      let tokens=0;
      class ImageProgress extends tf.BaseStreamer {
        put(){tokens++;if(tokens%12===0)send('generation',{index:i+1,count,pct:Math.min(98,Math.round(tokens/total*100))})}
        end(){}
      }
      const output=await model.generate_images({...inputs,min_new_tokens:total,max_new_tokens:total,do_sample:true,streamer:new ImageProgress()});
      const raw=output?.[0];
      if(!raw||!raw.data||!raw.width||!raw.height)throw Error('No image output');
      send('status',{text:'Reviewing generated image '+(i+1)+' of '+count+'…'});
      // Fail closed if the local output check cannot establish a safe subject.
      const labels=[...approvedLabels,...restrictedLabels],scores=await safety(raw,labels);
      const top=scores?.[0],restrictedScore=(scores||[]).filter(x=>restrictedLabels.includes(x.label)).reduce((n,x)=>n+Number(x.score||0),0);
      if(!top||!approvedLabels.includes(top.label)||restrictedScore>.30){
        withheld++;send('withheld',{index:i+1,count});continue;
      }
      // Send only checked pixels; encoding and PNG export happen in the main page.
      const pixels=new Uint8ClampedArray(raw.data);
      send('image',{index:i+1,count,width:raw.width,height:raw.height,channels:raw.channels,pixels});
      made++;
    }
    send('done',{made,withheld});
  }catch(e){send('failure',{text:'Image generation stopped. Try one image at a time, close other heavy tabs, or restart the model.'})}
  finally{busy=false}
}
self.onmessage=({data})=>{if(data?.type==='init')init();else if(data?.type==='generate')generate(data)};
