const home = "<!doctype html><html lang=\"tr\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>ECHO TV · Ülkeler</title>\n<style>\n*{box-sizing:border-box}body{margin:auto;max-width:1180px;padding:26px 4vw;background:#091322;color:#f3f8ff;font:16px system-ui}header,section,article,footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap}header{font-weight:850;font-size:21px;letter-spacing:1px}header b{color:#56ecd0}small,footer{color:#a7bacf;font-size:14px}header small{margin-left:auto;font-weight:400;letter-spacing:0}h1{font-size:clamp(29px,4vw,48px);margin:38px 0 6px}p{color:#a7bacf;margin:6px 0 22px}a,button,input{font:inherit;border:1px solid #354965;border-radius:10px;padding:10px 14px;color:inherit;background:#16263b;text-decoration:none;cursor:pointer}a:hover,button:hover{border-color:#56ecd0}section a:first-child{background:#56ecd0;color:#061e25;font-weight:700}input{width:100%;margin:26px 0 8px;cursor:text;padding:15px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;margin:12px 0}article{padding:18px;background:#111e31;border:1px solid #253951;border-radius:15px}article div{flex:1}article small{display:block;margin-top:3px}article img{width:36px;border-radius:3px}article footer{width:100%;margin-top:5px}footer a,footer button{flex:1;text-align:center;padding:9px;color:#c6e8ff}footer a{color:#56ecd0}aside{font-size:14px;color:#a7bacf} </style>\n<header><span>ECHO <b>TV</b></span><small>6 saatte bir güncelleme</small></header>\n<h1>Ülke ve bölge listeleri</h1><p id=\"info\">Listeler yükleniyor…</p>\n<section><a href=\"/tumulkeler.m3u\" download>Ülkelere göre gruplu M3U ↓</a><a href=\"/dunya.m3u\" download>Dünya M3U ↓</a></section>\n<input id=\"search\" type=\"search\" placeholder=\"Ülke adı veya koduyla ara\" aria-label=\"Ülke ara\">\n<aside id=\"status\" role=\"status\"></aside><main></main>\n<aside>Türkiye ve Almanya kendi kaynak listelerini kullanır. Diğer listeler dünya listesinden ayrılır.</aside>\n<script>\nconst $=s=>document.querySelector(s),fmt=n=>n.toLocaleString(\"tr-TR\"),norm=v=>v.toLocaleLowerCase(\"tr\").normalize(\"NFD\").replace(/[\\u0300-\\u036f]/g,\"\").replaceAll(\"ı\",\"i\");\nfetch(\"/ulkeler.json\").then(r=>r.json()).then(({total,items})=>{\n$(\"#info\").textContent=items.length+\" ülke ve bölge · Dünya listesinde \"+fmt(total)+\" kanal\";\nfunction render(){\n const q=norm($(\"#search\").value.trim()),main=$(\"main\");main.replaceChildren();\n for(const x of items){\n if(!norm(x.name+\" \"+x.cc+\" \"+x.slug).includes(q))continue;\n const card=document.createElement(\"article\");\n card.innerHTML='<img loading=\"lazy\" alt=\"\"><div><strong></strong><small></small></div><footer><a download>M3U indir ↓</a><button>Linki kopyala</button></footer>';\n const img=card.querySelector(\"img\");img.alt=x.cc.toUpperCase();img.src=\"https://flagcdn.com/w80/\"+(x.cc===\"uk\"?\"gb\":x.cc)+\".png\";\n card.querySelector(\"strong\").textContent=x.name;\n card.querySelector(\"small\").textContent=fmt(x.count)+\" kanal\";\n const a=card.querySelector(\"a\");a.href=\"/\"+x.slug+\".m3u\";\n const button=card.querySelector(\"button\");\n button.onclick=async()=>{try{await navigator.clipboard.writeText(a.href);button.textContent=\"Kopyalandı ✓\";setTimeout(()=>button.textContent=\"Linki kopyala\",1800)}catch{prompt(\"Adresi kopyala\",a.href)}};\n main.append(card);\n }\n $(\"#status\").textContent=main.children.length?main.children.length+\" liste\":\"Eşleşme bulunamadı\";\n}\n$(\"#search\").oninput=render;render()\n}).catch(()=>$(\"#info\").textContent=\"Listeler yüklenemedi. Sayfayı yenileyin.\")\n</script></html>";
const source = "https://raw.githubusercontent.com/memet1968konya/tv/master/echo-links/";
const lists = ["turkiye.m3u","almanya.m3u","dunya.m3u"];
const unavailable = () => new Response("Liste henüz hazır değil. Biraz sonra tekrar deneyin.", {status:503,headers:{"Retry-After":"120"}});
export default {
  async fetch(request) {
    if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405});
    const {origin,pathname} = new URL(request.url);
    const path = pathname.slice(1);
    const send = (body,type,status=200) => new Response(request.method==="HEAD"?null:body,{
      status, headers:{"Content-Type":type+"; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}
    });
    if (!path) return send(home,"text/html");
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
