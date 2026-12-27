const path='/home/user/last-tell/qa/';
let pw; try{pw=require(path+'node_modules/playwright')}catch(e){pw=require('playwright')}
const S=require(path+'checks/script.js');
(async()=>{const b=await pw.chromium.launch({executablePath:'/opt/pw-browsers/chromium'}).catch(()=>pw.chromium.launch());
const lines=await S.collect(b,process.argv[2]);await b.close();
const cnt={};lines.forEach(([w,t])=>{const k=`${w}「${t.slice(0,40)}」`;cnt[k]=(cnt[k]||0)+1});
console.log(Object.keys(cnt).filter(k=>cnt[k]>=3).map(k=>k+'×'+cnt[k]).join('\n')||'なし');})();
