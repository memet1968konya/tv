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
    if (!path) return send("ECHO TV\n\n"+lists.map(name=>origin+"/"+name).join("\n"),"text/plain");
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
