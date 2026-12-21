// Dependency-free PoE2 tree URL codec, Node.js. This checks wire format only.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const prefix = 'https://pathofexile2.com/game/passive-skill-tree/'
function requireValue(condition, message) {
  if (!condition) throw new Error(message)
}
export function decodeTree(input) {
  requireValue(typeof input === 'string' && input.length <= 620000, 'Invalid input length')
  let code = input.trim()
  if (code.startsWith(prefix)) code = code.slice(prefix.length)
  requireValue(/^[A-Za-z0-9_-]+={0,2}$/.test(code), 'Invalid URL or alphabet')
  const data = Buffer.from(code, 'base64url')
  const canonical = data.toString('base64url')
  requireValue(code === canonical || code === canonical.padEnd(Math.ceil(canonical.length/4)*4,'='), 'Invalid padding or noncanonical bits')
  let offset = 0
  function read(bytes) {
    requireValue(offset + bytes <= data.length, 'Truncated input')
    const value = data.readUIntBE(offset,bytes)
    offset += bytes
    return value
  }
  const version = read(4)
  requireValue(version === 7, 'Unsupported tree version')
  const classId = read(1), ascendancy = read(1), count = read(2)
  requireValue(count*4 <= data.length-offset, 'Truncated node list')
  const nodes = []
  for(let i=0;i<count;i++) {
    const node = {hash:read(2), flags:read(2)}
    requireValue(node.flags <= 3, 'Unsupported flag')
    if(node.flags & 1) node.weaponSet = read(1)
    if(node.flags & 2) node.overrideHash = read(2)
    nodes.push(node)
  }
  requireValue(offset === data.length, 'Unexpected trailing bytes')
  return {version,classId,ascendancy,nodes}
}
export function encodeTree(tree) {
  requireValue(tree.version === 7 && Array.isArray(tree.nodes) && tree.nodes.length<=65535, 'Invalid tree')
  const data = Buffer.alloc(8+7*tree.nodes.length)
  let offset=0
  function write(value,bytes) {
    requireValue(Number.isInteger(value)&&value>=0&&value<2**(8*bytes),'Invalid unsigned integer')
    offset=data.writeUIntBE(value,offset,bytes)
  }
  write(7,4); write(tree.classId,1); write(tree.ascendancy,1); write(tree.nodes.length,2)
  for(const node of tree.nodes) {
    const flags = Number(node.weaponSet!==undefined)+2*Number(node.overrideHash!==undefined)
    requireValue(node.flags===undefined||node.flags===flags, 'Field and flag mismatch')
    write(node.hash,2); write(flags,2)
    if(flags&1) write(node.weaponSet,1)
    if(flags&2) write(node.overrideHash,2)
  }
  const code=data.subarray(0,offset).toString('base64url')
  return prefix + code.padEnd(Math.ceil(code.length/4)*4,'=')
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const sample='AAAABwoAAAXO9AAArTcAAjpP1-wAAjpPNGMAAjpPvEYAAA=='
  const tree=decodeTree(sample)
  assert.deepEqual([tree.version,tree.classId,tree.ascendancy,tree.nodes.length],[7,10,0,5])
  assert.deepEqual(tree.nodes[1],{hash:0xad37,flags:2,overrideHash:0x3a4f})
  assert.equal(encodeTree(tree),prefix+sample)
  assert.deepEqual(decodeTree(prefix+sample),decodeTree(sample.slice(0,-2)))
  const combinations={...tree,nodes:[{hash:1,flags:0},{hash:1,flags:1,weaponSet:0},{hash:2,flags:2,overrideHash:5},{hash:2,flags:3,weaponSet:1,overrideHash:0}]}
  assert.deepEqual(decodeTree(encodeTree(combinations)),combinations)
  const raw=Buffer.from(sample,'base64url')
  for(let n=0;n<raw.length;n++)assert.throws(()=>decodeTree(raw.subarray(0,n).toString('base64url')))
  for(const [index,value] of [[3,6],[11,4],[7,4],[7,6]]) {
    const b=Buffer.from(raw);b[index]=value;assert.throws(()=>decodeTree(b.toString('base64url')))
  }
  for(const bad of ['!',sample+'=',sample.slice(0,-1),'https://example.com/'+sample])assert.throws(()=>decodeTree(bad))
  assert.throws(()=>encodeTree({...tree,classId:256}))
  console.log('PASS: official V7 vector, URL, padding, flags 0..3, all 34 truncations, invalid flags/count/version/host/range')
}
