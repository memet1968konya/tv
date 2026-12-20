// Set PANEL_USER and PANEL_PASS as Cloudflare Worker secrets. Use a random password.
const cookieName="__Host-echo";
const enc=new TextEncoder();
const attempts=new Map();
const ttl=8*3600;
const login=message=>`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ECHO TV · Giriş</title>
<style>
*{box-sizing:border-box}body{background:radial-gradient(ellipse at 30% 5%,#113345,transparent 58%),#08111f;color:#eef6ff;font:16px system-ui;margin:0;min-height:100svh;display:grid;place-items:center;padding:20px}
main{width:min(410px,100%);background:#101f31;border:1px solid #294059;padding:clamp(22px,6vw,38px);border-radius:24px;box-shadow:0 24px 80px #0005}
header{display:flex;align-items:center;font-size:23px;font-weight:900;letter-spacing:1px;gap:6px}b{color:#56ecd0}svg{margin-right:5px}
h1{font-size:27px;margin:32px 0 22px;letter-spacing:-.7px}label{font-size:14px;color:#cad8e6}input,button{display:block;width:100%;padding:14px;border:1px solid #344c65;border-radius:10px;font:inherit}input{background:#091626;color:white;margin:7px 0 18px}button{background:#56ecd0;color:#061e25;cursor:pointer;font-weight:750;margin-top:24px}button:hover{background:#8ff7e3}:focus-visible{outline:2px solid #56ecd0;outline-offset:3px}p{color:#ffb6a8;font-size:14px}small{display:block;color:#a8bed2;text-align:center;margin-top:20px}
</style><main><header><svg width="35" height="32" viewBox="0 0 35 32" fill="none" stroke="#56ecd0" stroke-width="2.5"><rect x="2" y="3" width="31" height="22" rx="6"/><path d="M12 30h11M15 10l6 4-6 4z"/></svg>ECHO <b>TV</b></header>
<h1>Panel girişi</h1><form action="/giris" method="post">
<label for="u">Kullanıcı adı</label><input id="u" name="user" autocomplete="username" autocapitalize="off" required maxlength="100">
<label for="p">Şifre</label><input id="p" name="pass" type="password" autocomplete="current-password" maxlength="256" required>
<p role="alert">${message}</p><button>Giriş yap</button></form><small>Oturum süresi 8 saat</small></main></html>`;

async function gate(req,env,url){
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://flagcdn.com; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'","Content-Type":"text/html; charset=utf-8"};
 const reply=(s,msg)=>new Response(req.method==="HEAD"?null:msg,{status:s,headers});
 const redirect=(value,age)=>new Response(null,{status:303,headers:{...headers,Location:"/","Set-Cookie":cookieName+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+age}});
 const post=req.method==="POST";
 if(post){
   const origin=req.headers.get("Origin");
   const site=req.headers.get("Sec-Fetch-Site");
   const local=(origin===url.origin || ((origin===null || origin==="null") && site==="same-origin"));
   if(!local || (site && site!=="same-origin"))return reply(403,login("İstek doğrulanamadı. Paneli yeni sekmede açıp tekrar deneyin."));
 }
 if(url.pathname==="/cikis")return post?redirect("",0):reply(405,"");
 if(!env.PANEL_USER || env.PANEL_USER.length>100 || !env.PANEL_PASS || env.PANEL_PASS.length>256)return reply(503,"Panel giriş ayarları eksik.");
 const hmac={name:"HMAC",hash:"SHA-256"};
 const key=await crypto.subtle.importKey("raw",enc.encode(env.PANEL_PASS),hmac,false,["sign","verify"]);
 const scope=JSON.stringify([url.origin,env.PANEL_USER]);
 if(post){
   if(url.pathname!=="/giris")return reply(405,"");
   const ip=req.headers.get("CF-Connecting-IP")||"local";
   const now=Date.now();
   let stat=attempts.get(ip);
   if(!stat || now>=stat.until)stat={count:0,until:now+300000};
   if(stat.count>=8)return reply(429,login("Çok fazla deneme. 5 dakika sonra tekrar deneyin."));
   if(!req.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded")||!req.body)return reply(400,login("Form geçersiz."));
   if(attempts.size>=4096)attempts.delete(attempts.keys().next().value);
   stat.count++;attempts.set(ip,stat);
   const reader=req.body.getReader(),bytes=new Uint8Array(4096);
   let size=0;
   while(true){
     const {done,value}=await reader.read();
     if(done)break;
     if(size+value.length>4096){reader.cancel();return reply(413,"");}
     bytes.set(value,size);size+=value.length;
   }
   const form=new URLSearchParams(new TextDecoder().decode(bytes.subarray(0,size)));
   const input=enc.encode(JSON.stringify([form.get("user"),form.get("pass")]));
   const expected=enc.encode(JSON.stringify([env.PANEL_USER,env.PANEL_PASS]));
   const sig=await crypto.subtle.sign("HMAC",key,expected);
   if(!await crypto.subtle.verify("HMAC",key,sig,input))return reply(401,login("Kullanıcı adı veya şifre hatalı."));
   attempts.delete(ip);
   const data=(now+ttl*1000)+"."+crypto.randomUUID();
   const mac=new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(scope+data)));
   return redirect(data+"."+Array.from(mac,b=>b.toString(16).padStart(2,"0")).join(""),ttl);
 }
 const token=(req.headers.get("Cookie")||"").split(/;\s*/).find(x=>x.startsWith(cookieName+"="))?.slice(cookieName.length+1)||"";
 const m=/^(\d{13})\.([a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(token);
 if(m && +m[1]>Date.now() && await crypto.subtle.verify("HMAC",key,Uint8Array.from(m[3].match(/../g),v=>parseInt(v,16)),enc.encode(scope+m[1]+"."+m[2]))){
   if(url.pathname==="/ulkeler.json")return null;
   return reply(200,home);
 }
 return url.pathname==="/ulkeler.json"?reply(401,""):reply(200,login(""));
}
const home = "<!doctype html><html lang=\"tr\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>ECHO TV · Ülkeler</title>\n<style>\n*{box-sizing:border-box}body{margin:auto;max-width:1180px;padding:26px 4vw;background:#091322;color:#f3f8ff;font:16px system-ui}header,section,article,footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap}header{font-weight:850;font-size:21px;letter-spacing:1px}header b{color:#56ecd0}small,footer{color:#a7bacf;font-size:14px}header small{margin-left:auto;font-weight:400;letter-spacing:0}h1{font-size:clamp(29px,4vw,48px);margin:38px 0 6px}p{color:#a7bacf;margin:6px 0 22px}a,button,input{font:inherit;border:1px solid #354965;border-radius:10px;padding:10px 14px;color:inherit;background:#16263b;text-decoration:none;cursor:pointer}a:hover,button:hover{border-color:#56ecd0}section a:first-child{background:#56ecd0;color:#061e25;font-weight:700}input{width:100%;margin:26px 0 8px;cursor:text;padding:15px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;margin:12px 0}article{padding:18px;background:#111e31;border:1px solid #253951;border-radius:15px}article div{flex:1}article small{display:block;margin-top:3px}article img{width:36px;border-radius:3px}article footer{width:100%;margin-top:5px}footer a,footer button{flex:1;text-align:center;padding:9px;color:#c6e8ff}footer a{color:#56ecd0}aside{font-size:14px;color:#a7bacf} </style>\n<header><span>ECHO <b>TV</b></span><small>6 saatte bir güncelleme</small><form action='/cikis' method='post'><button>Çıkış yap</button></form></header>\n<h1>Ülke ve bölge listeleri</h1><p id=\"info\">Listeler yükleniyor…</p>\n<section><a href=\"/tumulkeler.m3u\" download>Ülkelere göre gruplu M3U ↓</a><a href=\"/dunya.m3u\" download>Dünya M3U ↓</a></section>\n<input id=\"search\" type=\"search\" placeholder=\"Ülke adı veya koduyla ara\" aria-label=\"Ülke ara\">\n<aside id=\"status\" role=\"status\"></aside><main></main>\n<aside>Türkiye ve Almanya kendi kaynak listelerini kullanır. Diğer listeler dünya listesinden ayrılır.</aside>\n<script>\nconst $=s=>document.querySelector(s),fmt=n=>n.toLocaleString(\"tr-TR\"),norm=v=>v.toLocaleLowerCase(\"tr\").normalize(\"NFD\").replace(/[\\u0300-\\u036f]/g,\"\").replaceAll(\"ı\",\"i\");\nfetch(\"/ulkeler.json\").then(r=>r.json()).then(({total,items})=>{\n$(\"#info\").textContent=items.length+\" ülke ve bölge · Dünya listesinde \"+fmt(total)+\" kanal\";\nfunction render(){\n const q=norm($(\"#search\").value.trim()),main=$(\"main\");main.replaceChildren();\n for(const x of items){\n if(!norm(x.name+\" \"+x.cc+\" \"+x.slug).includes(q))continue;\n const card=document.createElement(\"article\");\n card.innerHTML='<img loading=\"lazy\" alt=\"\"><div><strong></strong><small></small></div><footer><a download>M3U indir ↓</a><button>Linki kopyala</button></footer>';\n const img=card.querySelector(\"img\");img.alt=x.cc.toUpperCase();img.src=\"https://flagcdn.com/w80/\"+(x.cc===\"uk\"?\"gb\":x.cc)+\".png\";\n card.querySelector(\"strong\").textContent=x.name;\n card.querySelector(\"small\").textContent=fmt(x.count)+\" kanal\";\n const a=card.querySelector(\"a\");a.href=\"/\"+x.slug+\".m3u\";\n const button=card.querySelector(\"button\");\n button.onclick=async()=>{try{await navigator.clipboard.writeText(a.href);button.textContent=\"Kopyalandı ✓\";setTimeout(()=>button.textContent=\"Linki kopyala\",1800)}catch{prompt(\"Adresi kopyala\",a.href)}};\n main.append(card);\n }\n $(\"#status\").textContent=main.children.length?main.children.length+\" liste\":\"Eşleşme bulunamadı\";\n}\n$(\"#search\").oninput=render;render()\n}).catch(()=>$(\"#info\").textContent=\"Listeler yüklenemedi. Sayfayı yenileyin.\")\n</script></html>";
const source = "https://raw.githubusercontent.com/memet1968konya/tv/master/echo-links/";
const lists = ["turkiye.m3u","almanya.m3u","dunya.m3u"];
const unavailable = () => new Response("Liste henüz hazır değil. Biraz sonra tekrar deneyin.", {status:503,headers:{"Retry-After":"120"}});
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(["/","/ulkeler.json","/giris","/cikis"].includes(url.pathname)){
      if(!["GET","POST","HEAD"].includes(request.method))return new Response(null,{status:405});
      const result=await gate(request,env,url);
      if(result)return result;
    }
    if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405});
    const {origin,pathname} = new URL(request.url);
    const path = pathname.slice(1);
    const send = (body,type,status=200) => new Response(request.method==="HEAD"?null:body,{
      status, headers:{"Content-Type":type+"; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}
    });

    if (path==="ulkeler.json" || (!lists.includes(path) && /^[a-z0-9-]{2,90}\.m3u$/.test(path))) {
      try {
        const index=path==="ulkeler.json";
        const res=await fetch("https://raw.githubusercontent.com/memet1968konya/tv/master/echo-countries/"+(index?"index.json":path),{cf:{cacheEverything:true,cacheTtl:120}});
        if(res.status===404)return send("Liste bulunamadı","text/plain",404);
        if(!res.ok)return unavailable();
        if(index)return send(await res.text(),"application/json");
        const playlist=request.method==="HEAD"?null:(await res.text()).replace(/^https?:\/\/[^/\s]+\/(world|de|tr)\//gm,(_,zone)=>origin+"/"+zone+"/");
        return new Response(playlist,{headers:{"Content-Type":"audio/x-mpegurl; charset=utf-8","Content-Disposition":"attachment; filename="+path,"Cache-Control":"no-store"}});
      }catch{return unavailable()}
    }
    const route = /^(tr|de|world)\/([a-z0-9][a-z0-9._-]{0,150})$/.exec(path);
    if (!route && !lists.includes(path)) return send("Bulunamadı","text/plain",404);
    try {
      const file = route ? route[1]+".json" : path;
      const res = await fetch(source+file,{cf:{cacheEverything:true,cacheTtlByStatus:{"200-299":120,"400-599":0}}});
      if (!res.ok) return unavailable();
      if (!route) {
        const text = await res.text();
        if (!text.startsWith("#EXTM3U") || !text.includes("@@ECHO_ORIGIN@@/")) return unavailable();
        return send(text.replaceAll("@@ECHO_ORIGIN@@/",origin+"/"),"audio/x-mpegurl");
      }
      const map = await res.json();
      if (!Object.hasOwn(map,route[2])) return send("Kanal bulunamadı","text/plain",404);
      const target = new URL(map[route[2]]);
      if (!["https:","http:"].includes(target.protocol) || target.username || target.password || target.origin===origin) return unavailable();
      return new Response(null,{status:302,headers:{Location:target.href,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
    } catch { return unavailable(); }
  }
};
