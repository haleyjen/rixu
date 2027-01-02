const {chromium}=require("playwright-core"),fs=require('fs'),assert=require('node:assert/strict');
const homepage="https://haleyjen.github.io/rixu/";
const html=fs.readFileSync('index.html','utf8');
const store="rixu.public.tasks.v1";
async function run(tests){
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
let errors=[];
async function open(width=1400,height=940,mobile=false){
 const ctx=await browser.newContext({viewport:{width,height},locale:"zh-CN",timezoneId:"Asia/Shanghai",isMobile:mobile,hasTouch:mobile});
 const page=await ctx.newPage();
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,300))});
 page.on('console',e=>{if(e.type()==='error')console.log('console:',e.text().slice(0,160))});
 const calls=[];
 await ctx.route('**/*',r=>{
  const url=r.request().url();
  if(url.startsWith(homepage))return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
  calls.push(url.split("?")[0]);return r.abort()
 });
 await page.goto(homepage);
 const iframe=page.locator('iframe');await iframe.waitFor({state:'visible',timeout:4800});
 const fr=await iframe.elementHandle().then(h=>h.contentFrame());const $=q=>fr.locator(q);page.setDefaultTimeout(2200);
 const nav=async name=>{if(!await $('#side').isVisible())await $('#menu').click();await $('#side .link').filter({hasText:name}).first().click()};
 const quick=async name=>{await $('#entry').fill(name);await $('#entry').press('Enter')};
 const snap=async(name)=>{await page.waitForTimeout(100);await page.screenshot({path:name+'.png'})};
 const getdata=async()=>{await page.waitForTimeout(150);return await page.evaluate(k=>JSON.parse(localStorage.getItem(k))?.doc?.rows,store)};
 const fit=async()=>{const current=await iframe.elementHandle().then(h=>h.contentFrame());const result=await current.evaluate(()=>[window.innerWidth,document.documentElement.scrollWidth]);assert(result[0]>=result[1]-1,'overflow '+result)};
 return {page,ctx,fr,$,nav,quick,snap,fit,getdata,calls}
}
try{await tests(open,assert);assert.deepEqual(errors,[]);if(!process.exitCode)console.log("OK")}finally{await browser.close()}
}
module.exports=fn=>run(fn).catch(e=>{console.error(e);process.exitCode=1})

module.exports(async(open,assert)=>{
const tasks=[];
async function test(name,fn,w=1420,h=920,touch=false){
 const env=await open(w,h,touch);
 try{await fn(env);await env.fit();assert.deepEqual(env.calls,[]);console.log("PASS",name)}
 catch(e){console.log("FAIL",name,e.message.slice(0,310),e.stack?.split("\n").find(l=>l.includes('/tests/verify'))?.trim());process.exitCode=1}
 finally{await env.ctx.close()}
}
const undo=async $=>$('#toast button').click();
async function planAdd({page,$},i,values){
 await $('.planAdd').nth(i).click();
 for(const v of values){await $('.planAddForm input').fill(v);await page.keyboard.press('Enter')}
 await page.keyboard.press("Escape")
}
async function slide({page},node,dist,slow=false){
 const c=await page.context().newCDPSession(page);
 await node.scrollIntoViewIfNeeded();const r=await node.boundingBox(),x=dist<0?r.x+r.width-14:r.x+14,y=r.y+Math.min(20,r.height/2);
 await page.frames()[1].evaluate(()=>{window.gest=[];for(const type of ['pointerdown','pointerup','pointercancel'])document.addEventListener(type,e=>window.gest.push([e.type,e.target.closest("button")?.className,e.target.tagName,e.clientX].join(".")),true)});
 const fire=(type,v)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:v==null?[]:[{x:v,y}]});
 await fire('touchStart',x);
 for(let k=1;k<=8;k++){await fire('touchMove',x+k*dist/8);await page.waitForTimeout(slow?70:16)}
 await fire('touchEnd');await page.waitForTimeout(130);await c.detach()
}
await test("single task Delete and text guard",async({page,$,quick})=>{
 await quick("Task One");await quick("Task Two");
 const first=$('.row').first(),r=await first.locator('.copy').boundingBox();
 await page.mouse.click(r.x+r.width-10,r.y+10);
 assert(await $('#taskPane').isVisible(),"task selected");
 await page.keyboard.press('Delete');assert.equal(await $('.row').count(),1);await undo($);
 await $('.taskTitle').first().click();await page.keyboard.press('Backspace');assert.equal(await $('.row').count(),2);
});
for(const [name,count] of [['周计划',7],['月计划',12]]){
 await test(name+' 选中跨组删除、恢复和归档',async env=>{
   const {page,$,nav}=env;await nav(name);
   await planAdd(env,0,['Alpha','Beta']);await planAdd(env,1,['Gamma']);
   const n=$('.planLine');assert.equal(await n.count(),3);
   const a=await n.nth(1).boundingBox(),b=await n.nth(2).boundingBox();
   await page.mouse.move(a.x+a.width*.68,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width*.55,b.y+b.height/2,{steps:12});await page.mouse.up();
   assert.equal(await $('.planPicked').count(),2,"drag selection");
   await page.keyboard.press("Delete");assert.equal(await n.count(),1,"delete");assert.equal(await $('.planHeading').count(),count);
   await undo($);assert.equal(await n.count(),3);
   const c=await n.first().boundingBox();await page.mouse.click(c.x+c.width*.65,c.y+c.height/2);
   assert.equal(await $('.planPicked').count(),1,"single");await page.keyboard.press('Backspace');assert.equal(await n.count(),2);await undo($);
   await $('.planCheck').first().click();assert.equal(await n.count(),2,"archive");await nav('已归档');
   assert.equal(await $('.row.done').count(),1,'archive entry');await $('.row.done .circle').click();await nav(name);
   assert.equal(await n.count(),3,"restore plan")
 })
}
await test('automated numbering and bullets',async({page,$,nav})=>{
 await nav('周计划');await $('#memo').click();const a=$('.memoArea');
 await a.fill("1. test");await a.press("Enter");assert.equal(await a.inputValue(),"1. test\n2. ");
 await a.press("Enter");assert.equal(await a.inputValue(),"1. test\n");
 await a.fill("一、test");await a.press("Enter");assert.equal(await a.inputValue(),"一、test\n二、");
 await a.fill("- [x] test");await a.press("Enter");assert.equal(await a.inputValue(),"- [x] test\n- [ ] ");
 await a.fill("a\nb");await a.press("Control+a");await $('.listTool').first().click();assert.equal(await a.inputValue(),"1. a\n2. b");
 await $('#dialog .primary').click();await $('#memo').click();assert.equal(await a.inputValue(),"1. a\n2. b");
});
await test('calendar single delete',async({page,$,nav})=>{
 await nav('日历');await $('#add').click();await $('.eventTitle').fill('Coffee');await $('.eventTitle').press('Enter');
 const event=$('#content .event').first();await event.click();
 assert.equal(await $('.singleEvent').count(),1);await page.keyboard.press('Delete');assert.equal(await $('#content .event').count(),0);
 await undo($);assert.equal(await $('#content .event').count(),1)
});
await test('habits and stats',async({page,$,quick,nav,getdata})=>{
 await nav('习惯打卡');await quick('Walk');await quick('Math');
 assert.equal(await $('.energyItem').count(),2);await $('.row .circle').first().click();
 assert.equal(await $('.habitDay.isToday.some').count(),1);await $('.energyChoice').click();await $('.checkList input').last().uncheck();await $('#dialog .primary').click();
 assert.equal(await $('.energyItem').count(),1);await $('.energyChoice').click();await $('#dialog button').getByText("全选").click();await $('#dialog .primary').click();
 if(!await $('.habitDay:not(.isToday):enabled').count())await $('[aria-label=查看上月打卡]').click();
 const d=$('.habitDay:not(.isToday):enabled').last();await d.click();assert.equal(await $('.checkList input').count(),2);
 await $('.checkList input').last().check();await $('#dialog .primary').click();assert((await getdata()).some(x=>x.title==="Math"&&Object.values(x.days).some(Boolean)),"retro");
 await nav('统计回顾');assert.equal(await $('.habitRate').count(),2);assert.equal(await $('.reviewCol').count(),7);
 await $('.reviewCol').first().click();await $('.review .segment button').last().click();assert(await $('.reviewCol').count()>=28)
});
await test('touch left, right safe, undo',async env=>{
 const {page,$,quick}=env;await quick('Touch task');const n=$('.row').first();
 await slide(env,n,253);assert.equal(await $('.row').count(),1);assert.equal(await $('.swipeAction').count(),0);
 await slide(env,n,-84);assert.equal(await $('.swipeAction').count(),1,"left reveal "+await env.fr.evaluate(()=>window.gest.join("/")));
 const r=await $('.swipeAction').boundingBox();assert(r.x>180,"button right");await $('.swipeAction').tap();assert.equal(await $('.row').count(),0);
 await undo($);await slide(env,n,-258,true);assert.equal(await $('.row').count(),0,"long left");await undo($)
},390,844,true)
await test("weekly drag to top only removes selected",async env=>{
 const {page,$,nav}=env;await nav("周计划");await planAdd(env,0,["A","B"]);await planAdd(env,1,["C"]);
 const item=$(".planLine").last(),r=await item.boundingBox();
 await page.mouse.move(r.x+r.width*.75,r.y+r.height/2);await page.mouse.down();await page.mouse.move(710,32,{steps:12});await page.mouse.up();
 assert.equal(await $(".planLine").count(),2,"drag to top");assert.equal(await $(".planHeading").count(),7);
 await undo($);assert.equal(await $(".planLine").count(),3)
});
await test("mobile week and month swipe",async env=>{
 const {$,nav,page}=env;
 for(const name of ['周计划','月计划']){
   await nav(name);await planAdd(env,0,['Label']);
   const t=$('.planLine').first();await slide(env,t,-248);
   assert.equal(await $('.planLine').count(),0,'mobile swipe '+name);await undo($);assert.equal(await $('.planLine').count(),1)
 }
},390,844,true);
await test("task archive restore, sync on refresh and review",async({page,fr,$,nav,quick,getdata})=>{
 await quick('Complete');await $('.row .circle').click();assert.equal(await $('.row').count(),0);await nav('已归档');
 assert.equal(await $('.row.done').count(),1);await nav('统计回顾');assert.equal(await $('.metric strong').first().innerText(),'1');
 await $('.reviewCol.todayCol').click();assert((await $('.reviewDetails').innerText()).includes('Complete'));
 const records=await getdata();assert(records.find(t=>t.title==="Complete").done);
 await page.reload();const frame=page.frameLocator("iframe");await frame.locator('#side .link').filter({hasText:"已归档"}).click();
 await frame.locator('.row.done .circle').click();await frame.locator('#side .link').filter({hasText:"今天"}).click();assert.equal(await frame.locator('.row').count(),1)
})

await test('mobile calendar left only and undo',async env=>{
 const {page,$,nav}=env;
 await nav("日历");await $('#add').click();await $('.eventTitle').fill('Mobile');await $('.eventTitle').press('Enter');await page.waitForTimeout(250);
 const block=$('#content .event').first();await slide(env,block,-89);
 assert.equal(await $('.swipeAction').count(),1,"calendar button");
 await $('.swipeAction').tap();assert.equal(await $('#content .event').count(),0);
 await undo($);assert.equal(await $('#content .event').count(),1)
},390,844,true)
await test("single deletes in plans never erase a heading",async env=>{
 const {$,page,nav}=env;await nav("周计划");await planAdd(env,1,['Test plan']);
 const item=$('.planTitle').first();await item.click();await item.press("Backspace");assert.equal(await item.inputValue(),'Test pla');
 await item.press('Escape');await $('.planHeading').nth(1).click();await page.keyboard.press('Delete');assert.equal(await $('.planHeading').count(),7);assert.equal(await $('.planLine').count(),1)
})

for(const width of [320,390,768,1024,1440]){
 await test("responsive "+width,async env=>{
   const {$,nav,quick,fit}=env;
   await nav("周计划");await planAdd(env,0,['A long memo for testing the width of a long plan text']);await fit();
   await nav("习惯打卡");await quick('A very long habit for layout testing');await fit();
   await nav('统计回顾');await fit();await $('.review .segment button').last().click();await fit();await nav("已归档");await fit();
 },width,860,width<=390)
}
})
