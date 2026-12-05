'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {build}=require('../fixtures/feature-showcase/build-from-template');
const dir=path.join(__dirname,'../fixtures/feature-showcase');
const png='data:image/png;base64,'+fs.readFileSync(path.join(dir,'assets/snake.png')).toString('base64');
const img={snake:png,food:png,background:png};
const sources={snake:fs.readFileSync(path.join(dir,'snake.js'),'utf8'),food:fs.readFileSync(path.join(dir,'food.js'),'utf8')};
function template(actor='arbitrary',scene='screen'){const empty={blocks:{},connections:{},comments:{}};return {variable_order:[],variables:{},broadcasts:{[scene]:[]},theatre:{scenes_order:[scene],scenes:{[scene]:{id:scene,name:'screen',screen_name:'屏幕',styles:['bg'],current_style_id:'bg',group_order:['group'],block_data_json:structuredClone(empty)}},actors:{[actor]:{id:actor,name:'actor',scene,styles:['costume'],current_style_id:'costume',block_data_json:structuredClone(empty)}},groups:{group:{id:'group',scene,actors:[actor],name:'',is_group:false,visible:true}},styles:{bg:{id:'bg',name:'bg'},costume:{id:'costume',name:'costume'},orphan:{id:'orphan',name:'unused'}}}};}
test('showcase builds from two templates with different IDs without changing either',()=>{
 for(const [actor,scene] of [['arbitrary','screen'],['different-actor','different-scene']]){
 const p=template(actor,scene),before=structuredClone(p),q=build(p,img,sources);assert.deepEqual(p,before);
 const actors=Object.values(q.theatre.actors);assert.equal(actors.length,2);assert.ok(actors.some(a=>a.id===actor));assert.ok(actors.every(a=>Object.keys(a.block_data_json.blocks).length>0));
 assert.equal(q.theatre.styles.orphan,undefined);assert.ok(q.variables['snake-demo-xs']);}
});
test('showcase rejects a template with colliding demo variables',()=>{
 const p=template();p.variables.v={id:'v',name:'蛇身X',value:0};assert.throws(()=>build(p,img,sources),/变量名或 ID/);
});
