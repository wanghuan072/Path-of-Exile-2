import { matchLabels, type PublicLabel } from "./screenshot-context";
import type {Worker} from "tesseract.js";

// Run only after a local file is selected. Never persist OCR or send the transcript.
export async function identify(file:File,signal:AbortSignal){
  let stage="loading";
  const result=(state:string,ids:string[]=[])=>({state,ids});
  const root=location.origin+"/ocr";
  let worker:Worker|undefined;
  let cancelled=false;
  const stop=()=>{
    cancelled=true;
    void worker?.terminate().catch(()=>{});
    worker=undefined;
  };
  if(signal.aborted)return result("cancelled");
  const limit=AbortSignal.any([signal,AbortSignal.timeout(12000)]);
  const halted=new Promise<ReturnType<typeof result>>(resolve=>{
    limit.addEventListener("abort",()=>resolve(result(signal.aborted?"cancelled":"timeout")),{once:true});
  });
  async function scan(){
    const [{createWorker,OEM,PSM},labels]=await Promise.all([
      import("tesseract.js"),
      fetch("/api/assistant-skills?catalog=2&v=4",{signal:limit}).then(r=>r.json() as Promise<PublicLabel[]>)
    ]);
    if(cancelled||limit.aborted)return result("cancelled");
    stage="decode";
    const bitmap=await createImageBitmap(file);
    const canvas=document.createElement("canvas");
    try{
      if(bitmap.width*bitmap.height>16000000 || cancelled)return result("decode");
      const scale=Math.min(2,1800/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const c=canvas.getContext("2d");
      if(!c)return result("decode");
      c.filter="grayscale(1) contrast(1.5) invert(1)";
      c.drawImage(bitmap,0,0,canvas.width,canvas.height);
    }finally{bitmap.close();}
    stage="worker";
    worker=await createWorker(["eng","chi_sim"],OEM.LSTM_ONLY,{
      workerPath:root+"/worker.min.js",workerBlobURL:false,corePath:root,langPath:root,
      errorHandler:()=>{},logger:()=>{}
    });
    if(cancelled||limit.aborted){stop();return result("cancelled");}
    stage="recognize";
    await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
    if(!worker || cancelled)return result("cancelled");
    const {data}=await worker.recognize(canvas);
    const first=matchLabels(data.text,labels);
    if(first.length || cancelled)return result("matched",first);
    // Isolate bright tooltip lettering against noisy art. Reuse the same
    // on-device worker. Never send pixel data to a search provider.
    const ctx=canvas.getContext("2d")!;
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    for(let i=0;i<pixels.data.length;i+=4){
      const shade=pixels.data[i]<85?0:255;
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=shade;
    }
    ctx.putImageData(pixels,0,0);
    const second=await worker.recognize(canvas);
    const ids=matchLabels(second.data.text,labels);
    return result(ids.length?"contrast_match":(data.text.trim()||second.data.text.trim())?"unmatched":"empty",ids);
  }
  try{return await Promise.race([scan(),halted]);}
  catch{return result(stage);}
  finally{stop();}
}
