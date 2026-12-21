// ASCII hero background. Option comes from <html data-hero="ripple|settle|fluent|compose">.

{
const opts=[
 {id:"ripple",name:"1 · Ripple",what:"One change drops in and ripples outward. Characters it passes snap into clean lines: every part of the app updates together. Click to drop your own."},
 {id:"settle",name:"2 · Settle",what:"Scattered characters drift and settle into tidy, indented lines of code, hold, then loosen again: chaos becoming a Line."},
 {id:"fluent",name:"3 · Fluent",what:"Plain English sentences quietly decode into the code they describe, and back: code you can read like a sentence."},
 {id:"compose",name:"4 · Compose",what:"Loose atoms gather into components, components into pages, and each page gets its check mark: small pieces composed and verified."}
];
const root=document.documentElement;
const cv=document.getElementById("ascii"),ctx=cv.getContext("2d");
// the moving parts draw on a second, sharp layer above the tint; the calm field stays on the blurred one
const lv=document.getElementById("ascii-live"),ltx=lv?lv.getContext("2d"):ctx;
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const FS=13,LH=18,FONT=`${FS}px "JetBrains Mono", monospace`;
let W,H,cols,rows,cw,dpr,mask,opt=opts[0],t0=performance.now(),drops=[],pt=null;

async function loadPretext(){try{return await import("https://cdn.jsdelivr.net/npm/@chenglou/pretext@1.0.0/dist/layout.js")}catch(e){return null}}
const PT=await Promise.race([loadPretext(),new Promise(r=>setTimeout(()=>r(null),2500))]);
await document.fonts.ready;

function colors(){const s=getComputedStyle(root);return{ink:s.getPropertyValue("--ink").trim(),acc:s.getPropertyValue("--acc").trim()}}
let C=colors();
function cellW(){
  if(PT){try{return PT.measureNaturalWidth(PT.prepare("MMMMMMMMMM",FONT))/10}catch(e){}}
  ctx.font=FONT;return ctx.measureText("MMMMMMMMMM").width/10;
}
// text-aware mask: pretext lays out the headline and intro the same way the browser does,
// so the field dims exactly where the words sit
function buildMask(){
  mask=new Float32Array(cols*rows).fill(1);
  for(const id of ["hero-title","hero-sub"]){
    const el=document.getElementById(id),r=el.getBoundingClientRect(),cs=getComputedStyle(el);
    const font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.2;
    let lines=null;
    if(PT){try{lines=PT.layoutWithLines(PT.prepareWithSegments(el.textContent,font),r.width,lh).lines.map(l=>l.width)}catch(e){}}
    if(!lines)lines=Array(Math.round(r.height/lh)).fill(r.width);
    lines.forEach((w,i)=>{
      const y0=r.top+i*lh-6,y1=y0+lh+12,x0=r.left-14,x1=r.left+w+14;
      for(let y=Math.max(0,Math.floor(y0/LH));y<=Math.min(rows-1,Math.floor(y1/LH));y++)
        for(let x=Math.max(0,Math.floor(x0/cw));x<=Math.min(cols-1,Math.floor(x1/cw));x++)mask[y*cols+x]=.12;
    });
  }
  // soft vignette toward the copy side
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)mask[y*cols+x]*=.55+.45*Math.min(1,x/cols*1.6);
}
function size(){
  dpr=Math.min(2,devicePixelRatio||1);W=cv.clientWidth;H=cv.clientHeight;cv.width=W*dpr;cv.height=H*dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);if(lv){lv.width=W*dpr;lv.height=H*dpr;ltx.setTransform(dpr,0,0,dpr,0,0)}cw=cellW();cols=Math.ceil(W/cw);rows=Math.ceil(H/LH);buildMask();init();
}
const rnd=n=>Math.random()*n|0,hash=(x,y)=>{let h=x*374761393+y*668265263;h=(h^h>>13)*1274126177;return((h^h>>16)>>>0)/4294967295};
const NOISE=".,'`:;-~";
function put(ch,x,y,a,acc,live=acc){if(a<.02||ch===" ")return;const g=live?ltx:ctx;g.globalAlpha=Math.min(1,a);g.fillStyle=typeof acc==="string"?acc:acc?C.acc:C.ink;g.fillText(ch,x,y)}

// ---------- 1 Ripple ----------
let order;
function rippleInit(){order=new Float32Array(cols*rows);drops=[]}
function ripple(t,dt){
  if(!drops.length||t-drops[drops.length-1].t>2600)drops.push({x:cols*(.45+Math.random()*.5),y:rows*(.15+Math.random()*.7),t});
  drops=drops.filter(d=>t-d.t<9000);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const i=y*cols+x;let ring=0;
    for(const d of drops){const age=(t-d.t)/1000,r=age*230,dist=Math.hypot((x-d.x)*cw,(y-d.y)*LH);const f=Math.abs(dist-r);if(f<16)ring=Math.max(ring,(1-f/16)*Math.max(0,1-age/6));if(f<10)order[i]=1}
    order[i]=Math.max(0,order[i]-dt*.00012);
    const m=mask[i],o=order[i];
    if(ring>.05){put(ring>.6?"o":ring>.3?"~":"-",x*cw,y*LH,ring*.6*m+.04,true);continue}
    if(o>.15&&y%2===0){const seg=hash(Math.floor(x/(3+hash(y,9)*7|0)),y)>.28;put(seg?"─":" ",x*cw,y*LH,o*.32*m,false);continue}
    const n=hash(x,y+Math.floor(t/1400+hash(x,y)*9));if(n<.28)put(NOISE[(n*97|0)%NOISE.length],x*cw,y*LH,.2*m*(1-o),false);
  }
}
// ---------- 2 Settle ----------
const CODE=`export function addTask(list, title) {
  const task = createTask(title)
  if (task.isEmpty) return list
  return list.with(task)
}

workflow("Add a task")
  .when("the user types a title")
  .then(addTask)
  .then(showTheList)

page("Tasks").states(["empty", "some", "all done"])
  .checks("every state has fixture data")
`.split("\n");
let parts;
function settleInit(){
  parts=[];const ox=Math.floor(cols*.57),oy=Math.max(2,Math.floor((rows-CODE.length)/2));
  CODE.forEach((ln,r)=>[...ln].forEach((ch,c)=>{if(ch!==" "&&ox+c<cols-1)parts.push({ch,tx:ox+c,ty:oy+r,sx:rnd(cols),sy:rnd(rows),d:r*.06+c*.004+Math.random()*.25})}));
}
const ease=x=>x<0?0:x>1?1:1-(1-x)**3;
function settle(t){
  const T=11000,p=(t%T)/T;
  for(const q of parts){
    let k=p<.45?ease((p/.45)*1.6-q.d):p<.75?1:1-ease(((p-.75)/.25)*1.4-q.d*.5);
    const x=q.sx+(q.tx-q.sx)*k,y=q.sy+(q.ty-q.sy)*k,i=Math.min(rows-1,Math.max(0,Math.round(y)))*cols+Math.min(cols-1,Math.max(0,Math.round(x)));
    const ch=k>.92?q.ch:NOISE[(q.tx+q.ty)%NOISE.length];
    put(ch,x*cw,y*LH,(k>.92?.5:.22)*mask[i],k>.92&&/[A-Za-z]/.test(ch)&&q.ty%5===0,k>.05&&k<1);
  }
}
// ---------- 3 Fluent ----------
const PAIRS=[
 ["When a user adds a task, the list shows it.","on(addTask).then(list.show(task))"],
 ["A task is done when its box is ticked.","task.done = box.isTicked"],
 ["Show only the tasks that are not done.","tasks.filter(task => !task.done)"],
 ["If the title is empty, ask for a title.","if (title.isEmpty) ask(\"a title\")"],
 ["Count the tasks that are left.","const left = tasks.count(notDone)"],
 ["Save the list after every change.","list.onChange(save)"],
 ["A page has three states: empty, some, done.","page.states(\"empty\",\"some\",\"done\")"],
 ["Every state needs fixture data.","check(state => state.hasFixture)"]
];
let rowsF;
function fluentInit(){rowsF=[];let y=Math.floor(rows*.14);while(y<rows*.78){rowsF.push({y,p:rnd(PAIRS.length),ph:Math.random()*8000,x:Math.floor(cols*(.56+Math.random()*.08))});y+=3}}
const GLY="abcdefghijklmnopqrstuvwxyz(){}.=>\"";
function fluent(t){
  for(const r of rowsF){
    const [en,code]=PAIRS[r.p],T=8000,p=((t+r.ph)%T)/T;
    let s,acc=false,dec;
    if(p<.4){s=en;dec=1}else if(p<.5){s=code;dec=(p-.4)/.1}else if(p<.9){s=code;dec=1;acc=true}else{s=en;dec=(p-.9)/.1}
    const L=Math.max(en.length,code.length);
    for(let c=0;c<L&&r.x+c<cols;c++){
      const i=r.y*cols+r.x+c,locked=c/L<dec;let ch=s[c]||" ";
      if(!locked&&ch!==" ")ch=GLY[(c*7+Math.floor(t/60))%GLY.length];
      put(ch,(r.x+c)*cw,r.y*LH,(locked?(acc?.42:.3):.16)*mask[i],acc&&locked&&/[(){}.=>]/.test(ch),!locked||acc);
    }
  }
}
// ---------- 4 Compose ----------
let comp;
function composeInit(){
  comp=[];const bw=Math.max(16,Math.floor(cols*.13)),bh=7;let x0=Math.floor(cols*.5);
  for(let px=x0;px+bw<cols-1;px+=bw+3){
    for(let py=2;py+bh*2+2<rows;py+=bh*2+4){
      const kids=[{x:px+2,y:py+2,w:bw-4,h:3},{x:px+2,y:py+6,w:Math.floor((bw-5)/2),h:3},{x:px+3+Math.floor((bw-5)/2),y:py+6,w:Math.ceil((bw-5)/2),h:3},{x:px+2,y:py+10,w:bw-4,h:3}];
      comp.push({x:px,y:py,w:bw,h:bh*2+1,kids,d:Math.random()*.15});
    }
  }
}
function box(b,k,a,acc,check){
  const per=2*(b.w+b.h),n=Math.floor(per*k);let c=0;
  const at=(x,y,ch)=>{if(c++<n&&x<cols&&y<rows)put(ch,x*cw,y*LH,a*mask[y*cols+x],acc)};
  for(let x=b.x;x<b.x+b.w;x++)at(x,b.y,x===b.x?"┌":x===b.x+b.w-1?"┐":"─");
  for(let y=b.y+1;y<b.y+b.h;y++)at(b.x+b.w-1,y,y===b.y+b.h-1?"┘":"│");
  for(let x=b.x+b.w-2;x>=b.x;x--)at(x,b.y+b.h-1,x===b.x?"└":"─");
  for(let y=b.y+b.h-2;y>b.y;y--)at(b.x,y,"│");
  if(check&&b.x+b.w-3<cols)put("✓",(b.x+b.w-3)*cw,(b.y)*LH,.9*mask[b.y*cols+b.x+b.w-3],true);
}
function compose(t){
  const T=10000,p=(t%T)/T;
  for(const g of comp){
    const out=p>.88?1-(p-.88)/.12:1;
    for(const k of g.kids){
      const a=ease((p-g.d)/.12);
      for(let i=0;i<6;i++){const sx=hash(k.x+i,k.y)*cols,sy=hash(k.y,k.x+i)*rows,tx=k.x+(i%3)*k.w/2,ty=k.y+(i>2?k.h-1:0);
        const x=sx+(tx-sx)*a,y=sy+(ty-sy)*a;if(a<1)put("·",x*cw,y*LH,.35*out*mask[Math.min(rows-1,y|0)*cols+Math.min(cols-1,x|0)],false)}
      if(p>.12+g.d)box(k,ease((p-.12-g.d)/.18),.4*out,false,false);
    }
    if(p>.38+g.d)box(g,ease((p-.38-g.d)/.2),.38*out,true,false);
    if(p>.62+g.d)box(g,1,0,true,p<.88);
  }
}

// ---------- the Line: one feature shown as story -> code -> Fluent -> summary, decoding in place ----------
const STAGES=[
 ["story","#d9c3a5",["As a user, I add a task by typing its title.","An empty title is not added.","The list shows the new task at the end."]],
 ["code","#9fb7d9",["function addTask(list, title) {","  if (title.trim() === \"\") return list","  return [...list, { title, done: false }]","}"]],
 ["fluent","#b9a3e3",["add a task to the list:","  when the title is empty, keep the list","  otherwise put a new task with the title","  at the end of the list"]],
 ["summary","#a3cdb4",["Adds a task to the end of the list.","Skips empty titles.","✓ 2 checks pass   ✓ named like it reads"]]
];
const SCR="abcdefghijklmnopqrstuvwxyz{}()[].=:;\"";
function lineStage(t){
  const fade=1-Math.min(1,scrollY/(innerHeight*.45));if(W<900||fade<=0)return;
  t=Math.max(0,t);const HOLD=3600,MOVE=900,P=HOLD+MOVE,N=STAGES.length,k=Math.floor(t/P)%N,p=(t%P)/MOVE,cur=STAGES[k][2],prev=STAGES[(k+N-1)%N][2],col=STAGES[k][1],pcol=STAGES[(k+N-1)%N][1];
  const dec=Math.min(1,p),width=Math.max(...STAGES.flatMap(s=>s[2].map(l=>l.length))),n=Math.max(cur.length,prev.length);
  const x0=Math.min(cols-width-3,Math.floor(cols*.6)),y0=Math.floor(rows*.42)-2;
  // the path: story -> code -> fluent -> summary, current step lit
  let x=x0;STAGES.forEach(([name,c],i)=>{for(const ch of name)put(ch,(x++)*cw,y0*LH,(i===k?.9:.3)*fade,i===k?c:false,true);if(i<STAGES.length-1){x++;put("→",x*cw,y0*LH,.3,false,true);x+=2}});
  for(let r=0;r<n;r++){const a=cur[r]||"",b=prev[r]||"",L=Math.max(a.length,b.length);
    for(let c=0;c<L;c++){const locked=c/L<dec*1.15-(r*.06);let ch=locked?(a[c]||" "):(b[c]||" ");
      if(!locked&&dec>0&&dec<1&&(a[c]||b[c])&&(a[c]||b[c])!==" ")ch=SCR[(c*7+r*3+Math.floor(t/50))%SCR.length];
      put(ch,(x0+c)*cw,(y0+2+r)*LH,(locked?.85:.4)*fade,locked?col:pcol,true)}}
}
const impl={ripple:[rippleInit,ripple],settle:[settleInit,settle],fluent:[fluentInit,fluent],compose:[composeInit,compose]};
function init(){impl[opt.id][0]()}
let last=performance.now();
function frame(now){
  const t=now-t0,dt=Math.min(64,now-last);last=now;
  ctx.clearRect(0,0,W,H);ctx.font=FONT;ctx.textBaseline="top";if(lv){ltx.clearRect(0,0,W,H);ltx.font=FONT;ltx.textBaseline="top"}
  impl[opt.id][1](reduce?7000:t,dt);lineStage(reduce?2000:t);
  if(!reduce)requestAnimationFrame(frame);
}
function select(id){opt=opts.find(o=>o.id===id)||opts[0];t0=performance.now();init();if(reduce)frame(performance.now())}
document.getElementById("hero")?.addEventListener("pointerdown",e=>{if(opt.id==="ripple"&&!e.target.closest("a,button"))drops.push({x:e.clientX/cw,y:e.clientY/LH,t:performance.now()-t0})});
new ResizeObserver(size).observe(cv);
new MutationObserver(()=>{C=colors()}).observe(root,{attributes:true,attributeFilter:["data-theme"]});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>{C=colors()});
size();select(root.dataset.hero||"ripple");
if(!reduce)requestAnimationFrame(frame);

// the field is a fixed page background: keep the text mask under the words as the page scrolls
{let q=0;addEventListener("scroll",()=>{if(!q)q=requestAnimationFrame(()=>{q=0;buildMask()})},{passive:true})}

}
