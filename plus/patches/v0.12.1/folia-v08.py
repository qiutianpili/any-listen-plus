# 2026-11-30 Folia v0.8 ports into the AL 0.12.1 bundle (run by manual.py after manual_popup.py)
#  - mediaSession artist falls back to 未知歌手 (upstream 93516ac8e: no raw key / blank when a song has no singer)
#  - online search auto-loads the next page at the bottom (upstream 865fb1e25): songs (virtual list onscroll) + songlists (IntersectionObserver sentinel)
p='new/patched/public/indexCV3Yd-OS.js'
s=open(p,encoding='utf-8').read()
def r(a,b,n=1):
    global s; assert s.count(a)==n,(s.count(a),a[:80]); s=s.replace(a,b)
r("let n={title:Z.musicInfo.name,artist:Z.musicInfo.singer,album:","let n={title:Z.musicInfo.name,artist:Z.musicInfo.singer||`未知歌手`,album:")
# virtual list passes its scroll container as 2nd arg
r("Math.abs(e-f)>t.itemheight*.6&&v(e),t.onscroll?.(e)}","Math.abs(e-f)>t.itemheight*.6&&v(e),t.onscroll?.(e,c)}")
# --- song search (L4) ---
r("c={searchId:``,extId:``,source:``,text:``},l=[],u=(e,n)=>{c.extId=t.source.extensionId;let r=c.extId;c.source=t.source.id;let i=c.source;n!=null&&(c.text=n),o.page=e,l=[e,c.text];let u=oc();c.searchId=u,o.loading=!0;let{promise:d,total:f}=Gd(r,i,c.text,``,e,o.limit);o.total=f,o.id=u,d.then(({list:e,total:t,limit:n,page:r})=>{if(u!=c.searchId)return;o.total!==t&&(o.total=t),o.limit!==n&&(o.limit=n),o.page!==r&&(o.page=r),o.error=!1,k(a,e);",
  "c={searchId:``,extId:``,source:``,text:``},l=[],aM=0,u=(e,n,ap)=>{if(ap&&(aM||o.loading))return;c.extId=t.source.extensionId;let r=c.extId;c.source=t.source.id;let i=c.source;n!=null&&(c.text=n),ap||(o.page=e,l=[e,c.text]);let u=oc();c.searchId=u,ap?aM=1:o.loading=!0;let{promise:d,total:f}=Gd(r,i,c.text,``,e,o.limit);ap||(o.total=f,o.id=u),d.then(({list:e,total:t,limit:n,page:r})=>{if(u!=c.searchId)return;o.total!==t&&(o.total=t),o.limit!==n&&(o.limit=n),o.page!==r&&(o.page=r),o.error=!1;if(ap){let s0=new Set(I(a).map(x=>x.id));k(a,[...I(a),...e.filter(x=>!s0.has(x.id))]);return}k(a,e);")
r("}).catch(e=>{console.log(e),u==c.searchId&&(o.error=!0,k(a,[]))}).finally(()=>{u==c.searchId&&(o.loading=!1)})};P(()=>{if(!t.source)return;let e=1;if(n()[$.page]){let t=parseInt(n()[$.page]);Number.isNaN(t)&&(t=1),e=t}na(()=>{u(e,n()[$.query]||``)})});var d=I4()",
  "}).catch(e=>{console.log(e),!ap&&u==c.searchId&&(o.error=!0,k(a,[]))}).finally(()=>{ap?aM=0:u==c.searchId&&(o.loading=!1)})};P(()=>{if(!t.source)return;let e=1;if(n()[$.page]){let t=parseInt(n()[$.page]);Number.isNaN(t)&&(t=1),e=t}na(()=>{u(e,n()[$.query]||``)})});var d=I4()")
r("source:`search`,get listinfo(){return I(e)},onreload:()=>{u(...l)}}),e=>k(s,e,!0),()=>I(s))}",
  "source:`search`,get listinfo(){return I(e)},onscroll:(e,el)=>{el&&!aM&&!o.loading&&!o.error&&o.page*o.limit<o.total&&el.scrollHeight-e-el.clientHeight<Math.max(320,el.clientHeight*.5)&&u(o.page+1,null,!0)},onreload:()=>{u(...l)}}),e=>k(s,e,!0),()=>I(s))}")
# --- songlist search (n3 grid + r3 loader) ---
r("w(i),Po(i,()=>up({offset:`0.22rem`})),w(r);var a=N(r,2),o=e=>{var n=e3();",
  "w(i),Po(i,()=>up({offset:`0.22rem`})),w(r);{let sn=document.createElement(`div`);sn.style.cssText=`height:1px;width:100%`;r.appendChild(sn);P(()=>{let io=new IntersectionObserver(x=>{x[0]?.isIntersecting&&t.onmore?.()},{rootMargin:`320px 0px`});io.observe(sn);return()=>io.disconnect()})}var a=N(r,2),o=e=>{var n=e3();")
r("s={searchId:``,extId:``,source:``,text:``},c=[],l=(e,n)=>{s.extId=t.source.extensionId;let r=s.extId;s.source=t.source.id;let i=s.source;n!=null&&(s.text=n),o.page=e,c=[e,s.text];let l=oc();s.searchId=l,o.loading=!0;let{promise:u,total:d}=q4(r,i,s.text,e,o.limit);o.total=d,u.then(({list:e,total:t,limit:n,page:r})=>{l==s.searchId&&(o.total!==t&&(o.total=t),o.limit!==n&&(o.limit=n),o.page!==r&&(o.page=r),o.error=!1,k(a,e),console.log(e))}).catch(e=>{console.log(e),l==s.searchId&&(o.error=!0,k(a,[]))}).finally(()=>{l==s.searchId&&(o.loading=!1)})};",
  "s={searchId:``,extId:``,source:``,text:``},c=[],aM=0,l=(e,n,ap)=>{if(ap&&(aM||o.loading))return;s.extId=t.source.extensionId;let r=s.extId;s.source=t.source.id;let i=s.source;n!=null&&(s.text=n),ap||(o.page=e,c=[e,s.text]);let l=oc();s.searchId=l,ap?aM=1:o.loading=!0;let{promise:u,total:d}=q4(r,i,s.text,e,o.limit);ap||(o.total=d),u.then(({list:e,total:t,limit:n,page:r})=>{if(l==s.searchId){o.total!==t&&(o.total=t),o.limit!==n&&(o.limit=n),o.page!==r&&(o.page=r),o.error=!1;if(ap){let s0=new Set(I(a).map(x=>x.id));k(a,[...I(a),...e.filter(x=>!s0.has(x.id))])}else k(a,e)}}).catch(e=>{console.log(e),!ap&&l==s.searchId&&(o.error=!0,k(a,[]))}).finally(()=>{ap?aM=0:l==s.searchId&&(o.loading=!1)})};")
r("get list(){return I(a)},get listInfo(){return o},onreload:()=>{l(...c)}})",
  "get list(){return I(a)},get listInfo(){return o},onmore:()=>{!aM&&!o.loading&&!o.error&&I(a).length&&o.page*o.limit<o.total&&l(o.page+1,null,!0)},onreload:()=>{l(...c)}})")
open(p,'w',encoding='utf-8').write(s); print('v08 ok')
