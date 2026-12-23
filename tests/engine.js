// Checks the parts of the ranking that need no page. node tests/engine.js
const fs=require('fs'),path=require('path'),assert=require('assert'),src=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const line=src('rank.js').split('\n').find(l=>l.startsWith('function without('));const without=new Function(line+';return without')();
const line2=src('rank.js').split('\n').find(l=>l.startsWith('function renamed('));const renamed=new Function(line+line2+';return renamed')();
const is=x=>y=>x.includes(y);
assert.equal(without([1,'a','b','c'],is('a')),null); // b and c were never compared, so this mustn't become a tie
assert.deepEqual(without([2,'a','b','c'],is('a')),[1,'b','c']);
assert.deepEqual(without([3,'a','b','c'],is('b')),[2,'a','c']);
assert.deepEqual(without([1,'a','b','c'],is('c')),[1,'a','b']);
assert.deepEqual(without([0,'b','c'],is('a')),[0,'b','c']); // a real tie stays when something else goes
assert.equal(without([0,'b','c'],is('c')),null);assert.equal(without([2,'a','b'],is('a')),null);
// two ids that have become one
const to=x=>x==='b'?'a':x;
assert.deepEqual(renamed([3,'a','b','c'],to),[2,'a','c']);assert.deepEqual(renamed([1,'a','b','c'],to),[1,'a','c']);assert.deepEqual(renamed([1,'c','a','b'],to),[1,'c','a']);
assert.equal(renamed([0,'a','b'],to),null);assert.equal(renamed([2,'b','a'],to),null);assert.deepEqual(renamed([0,'b','c'],to),[0,'a','c']);assert.deepEqual(renamed([2,'c','d'],to),[2,'c','d']);
console.log('ok engine');
