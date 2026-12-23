type Chat = { sessionId?: string };

// Apply this tab's edits to the latest account snapshot. A concurrent deletion
// takes precedence. Independent edits to one thread are kept as separate chats.
export function mergeChats<T extends Chat>(base:T[], local:T[], remote:T[], newId:()=>string) {
  const before=new Map(base.map(c=>[c.sessionId,c]));
  const current=new Map(remote.map(c=>[c.sessionId,c]));
  const seen=new Set<string|undefined>();
  const result:T[]=[];
  const same=(a:T,b:T)=>JSON.stringify(a)===JSON.stringify(b);
  for(const chat of local) {
    const id=chat.sessionId;
    const previous=before.get(id), other=current.get(id);
    if(previous && !other) continue;
    if(previous && other && !same(other,previous) && !same(chat,other)) {
      if(!same(chat,previous)) result.push({...chat,sessionId:newId()});
      result.push(other);
    } else result.push(chat);
    seen.add(id);
  }
  return [...result,...remote.filter(c=>!before.has(c.sessionId)&&!seen.has(c.sessionId))];
}
