// Checks the parts of the ranking that need no page. node tests/engine.js
const fs=require('fs'),path=require('path'),assert=require('assert'),src=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const line=src('rank.js').split('\n').find(l=>l.startsWith('function without('));const without=new Function(line+';return without')();
const is=x=>y=>x.includes(y);
assert.equal(without([1,'a','b','c'],is('a')),null); // b and c were never compared, so this mustn't become a tie
assert.deepEqual(without([2,'a','b','c'],is('a')),[1,'b','c']);
assert.deepEqual(without([3,'a','b','c'],is('b')),[2,'a','c']);
assert.deepEqual(without([1,'a','b','c'],is('c')),[1,'a','b']);
assert.deepEqual(without([0,'b','c'],is('a')),[0,'b','c']); // a real tie stays when something else goes
assert.equal(without([0,'b','c'],is('c')),null);assert.equal(without([2,'a','b'],is('a')),null);
console.log('ok engine');
