// Offline smoke test only. Never publishes data or infers permissions.
import {readFileSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
const nonempty=v=>typeof v==='string'&&v.trim().length>0
const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
function inspect(name,raw){
 const canonical=['characters','index'].includes(name)?Array.isArray(raw):obj(raw)
 if(!canonical||!Object.keys(raw).length)throw Error(name+': missing or changed root')
 let warnings=0,excluded=0
 const ids=new Set(),assets=new Set()
 if(name==='index'){
  function walk(list,parent='',depth=0){
   if(!Array.isArray(list)||depth>40)throw Error('invalid directory')
   for(const item of list){
    if(!obj(item)||!nonempty(item.name)||item.name.includes('/')||item.name.includes('\\')||item.name==='..')throw Error('invalid path')
    const path=item.name==='.'?parent:parent+item.name
    if(item.type==='directory')walk(item.contents,path?path+'/':'',depth+1)
    else if(item.type==='file'&&/\.(png|webp)$/i.test(path))assets.add(path)
   }
  }
  walk(raw)
  if(!assets.size)throw Error('no image entries')
  return {assets,summary:{imagePaths:assets.size}}
 }
 for(const [key,row] of Object.entries(raw)){
  if(!obj(row))throw Error(name+' invalid record '+key)
  let id=key,ok=false
  if(name==='characters'){
   id=row.metadata_id
   ok=nonempty(row.name)&&Number.isInteger(row.integer_id)&&['strength','dexterity','intelligence'].every(k=>Number.isFinite(row.base_stats?.[k]))
  }else if(name==='skill_gems'){
   id=row.base_item?.id
   if(row.base_item?.release_state!=='released')excluded++
   ok=id===key&&nonempty(row.base_item?.display_name)&&nonempty(row.gem_type)&&Array.isArray(row.grants_skills)
   if(!row.icon_dds_file)warnings++
  }else if(name==='uniques'){
   ok=nonempty(row.name)&&nonempty(row.item_class)
   if(!row.visual_identity?.dds_file)warnings++
  }else if(name==='world_areas'){
   if(key==='NULL'||row.name==='NULL'){excluded++;continue}
   ok=nonempty(row.id)&&nonempty(row.name)&&Array.isArray(row.connections)&&Array.isArray(row.bosses)
  }
  if(!ok||!nonempty(id)||ids.has(id))throw Error(name+' review schema or duplicate id at '+key)
  ids.add(id)
 }
 return {summary:{records:ids.size,excluded,warnings}}
}
function run(data){
 const {assets,summary}=inspect('index',data.index)
 const result={index:summary}
 for(const name of ['characters','skill_gems','uniques','world_areas']){
  result[name]=inspect(name,data[name]).summary
  if(['skill_gems','uniques'].includes(name)){
   const rows=Object.values(data[name])
   result[name].exactImageCandidates=rows.filter(row=>{
    const key=name==='skill_gems'?row.icon_dds_file:row.visual_identity?.dds_file
    return typeof key==='string'&&/\.dds$/i.test(key)&&['.webp','.png'].some(ext=>assets.has(key.slice(0,-4)+ext))
   }).length
  }
 }
 return result
}
function selfTest(){
 const c={metadata_id:'test',integer_id:0,name:'Fixture',base_stats:{strength:0,dexterity:1,intelligence:2}}
 const data={index:[{type:'directory',name:'.',contents:[{type:'file',name:'fixture.webp'}]}],characters:[c],skill_gems:{g:{base_item:{id:'g',display_name:'Example',release_state:'released'},gem_type:'active',grants_skills:['s'],icon_dds_file:'fixture.dds'}},uniques:{u:{name:'Example',item_class:'Example'}},world_areas:{NULL:{name:'NULL'},a:{name:'Example',id:'a',connections:[],bosses:[]}}}
 const report=run(data)
 assert.equal(report.skill_gems.exactImageCandidates,1)
 assert.equal(report.world_areas.excluded,1)
 assert.equal(report.uniques.warnings,1)
 for(const invalid of [{index:[]},{characters:[c,c]},{skill_gems:{g:{}}},{world_areas:[]},{index:[{name:'../x',type:'file'}]}])assert.throws(()=>run({...data,...invalid}))
 console.log('PASS: synthetic fixtures, zero-valued stats, DDS matching, missing art, sentinel, invalid roots, duplicate IDs, malformed rows and paths')
}
if(process.argv[2]==='--self-test')selfTest()
else{
 if(!process.argv[2])throw Error('Usage: node tools/audit-repoe.mjs <local-directory> | --self-test')
 const data={},files={}
 for(const name of ['index','characters','skill_gems','uniques','world_areas']){
  const path=join(process.argv[2],name+'.json')
  if(statSync(path).size>128*1024*1024)throw Error(name+' exceeds smoke-test size limit')
  const b=readFileSync(path)
  files[name]={bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')}
  data[name]=JSON.parse(b.toString('utf8'))
 }
 console.log(JSON.stringify({status:'review_required',files,checks:run(data)},null,2))
}
