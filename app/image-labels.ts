import { matchLabels, type PublicLabel } from "./screenshot-context";
import type {Worker} from "tesseract.js";

// Run only after a local file is selected. Never persist OCR or send the transcript.
export async function identify(file:File,signal:AbortSignal):Promise<string[]>{
  const root=location.origin+"/ocr";
  let worker:Worker|undefined;
  let cancelled=false;
  const stop=()=>{
    cancelled=true;
    void worker?.terminate().catch(()=>{});
    worker=undefined;
  };
  const limit=AbortSignal.any([signal,AbortSignal.timeout(12000)]);
  const halted=new Promise<string[]>(resolve=>{
    limit.addEventListener("abort",()=>resolve([]),{once:true});
  });
  async function scan(){
    const [{createWorker,OEM,PSM},labels]=await Promise.all([
      import("tesseract.js"),
      fetch("/api/assistant-skills?catalog=2&v=4",{signal:limit}).then(r=>r.json() as Promise<PublicLabel[]>)
    ]);
    if(cancelled||limit.aborted)return [];
    const bitmap=await createImageBitmap(file);
    const canvas=document.createElement("canvas");
    try{
      if(bitmap.width*bitmap.height>16000000 || cancelled)return [];
      const scale=Math.min(2,1800/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const c=canvas.getContext("2d");
      if(!c)return [];
      c.filter="grayscale(1) contrast(1.5) invert(1)";
      c.drawImage(bitmap,0,0,canvas.width,canvas.height);
    }finally{bitmap.close();}
    worker=await createWorker(["eng","chi_sim"],OEM.LSTM_ONLY,{
      workerPath:root+"/worker.min.js",workerBlobURL:false,corePath:root,langPath:root,
      errorHandler:()=>{},logger:()=>{}
    });
    if(cancelled||limit.aborted){stop();return [];}
    await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
    if(!worker || cancelled)return [];
    const {data}=await worker.recognize(canvas);
    return matchLabels(data.text,labels);
  }
  try{return await Promise.race([scan(),halted]);}
  catch{return [];}
  finally{stop();}
}
