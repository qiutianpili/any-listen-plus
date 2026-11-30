# 2026-11-29: hand-written popup hunks (port2 mis-mapped Svelte locals in Ca->Jf and xa->Kf) + __alHist list enum
p='new/patched/public/indexCV3Yd-OS.js'
n=open('new/pristine/public/indexCV3Yd-OS.js',encoding='utf-8').read(); s=open(p,encoding='utf-8').read()
A='function Jf(e,t){'; Z='ba([`click`]);var Yf='
i=n.index(A); j=n.index(Z,i); src=n[i:j]
def r(a,b):
    global src; assert src.count(a)==1,a; src=src.replace(a,b)
r("T(t,!0);let n=","T(t,!0);let Pn=!1,n=")
r("a=e=>{if(I(r))","a=e=>{if(t.pin){e.stopPropagation(),Pn=!Pn,u.classList.toggle(`al-pinned`,Pn),o&&=(clearTimeout(o),null),k(r,Pn),t.onvisible?.(Pn);return}if(I(r))")
r("c=()=>{t.debug||(","c=()=>{t.debug||Pn||(")
r("var l={hide:()=>{k(r,!1),t.onvisible?.(I(r))}}","var l={hide:()=>{Pn||(k(r,!1),t.onvisible?.(I(r)))}}")
r("get btnel(){return I(i)},","get btnel(){return I(i)},get near(){return t.pin},")
i2=s.index(A); j2=s.index(Z,i2); s=s[:i2]+src+s[j2:]
NEAR="if(t.near){let B=t.btnel.getBoundingClientRect(),E=I(n),P=E.parentElement,vw=window.innerWidth,vh=window.innerHeight,q=document.createElement(`div`);q.style.cssText=`position:${getComputedStyle(P).position};left:0;top:0;width:100px;height:100px;visibility:hidden;pointer-events:none;margin:0;padding:0;border:0`;P.parentNode.appendChild(q);let Q=q.getBoundingClientRect();q.remove();let zk=Q.width/100||1,pw=E.offsetWidth*zk,ph=E.offsetHeight*zk,g=8,up=B.top-g-8,dn=vh-8-B.bottom-g,ab=ph<=up||up>=dn,av=Math.max(0,ab?up:dn);t.maxheight&&t.maxheight*zk<av&&(av=t.maxheight*zk),ph=Math.min(ph,av);let tp=ab?B.top-g-ph:B.bottom+g;k(r,ab);let lf=B.left+B.width/2-pw/2;lf=Math.max(8,Math.min(lf,vw-pw-8));s.top=(tp-Q.top)/zk,s.left=(lf-Q.left)/zk,s.maxHeight=av/zk,s[`--arrow-left`]=(B.left+B.width/2-lf)/zk-8,c();return}"
i=s.index('function Kf(');a=s.index('if(n.near){',i);b=s.index('return}',a)+7; s=s[:a]+NEAR+s[b:]
assert s.count('let T=w.LAST_PLAYED')==1; s=s.replace('let T=w.LAST_PLAYED','let T=Ms.LAST_PLAYED')
open(p,'w',encoding='utf-8').write(s); print('popup ok')
