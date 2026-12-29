// Capture the actual compiled Storybook workspaces with touch and phone viewport settings.
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const root = resolve("storybook-static");
const output = resolve(root, "academic-mobile-review");
await mkdir(output, { recursive: true });
const types = { ".html":"text/html", ".js":"text/javascript", ".mjs":"text/javascript", ".css":"text/css", ".json":"application/json", ".svg":"image/svg+xml", ".woff2":"font/woff2", ".png":"image/png", ".webp":"image/webp" };
const server=createServer(async (request,response)=>{
  try{
    const pathname=decodeURIComponent(new URL(request.url,"http://localhost").pathname);
    const file=resolve(root,"."+pathname);
    if(!file.startsWith(root+sep)) throw Error("Invalid path");
    const bytes=await readFile(file);
    response.writeHead(200,{"Content-Type":types[extname(file)]??"application/octet-stream"});
    response.end(bytes);
  }catch{if(!response.headersSent)response.writeHead(404);response.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const address=server.address();
const browser=await chromium.launch({headless:true});
try{
  for(const [width,height] of [[320,640],[390,844],[820,1024]]){
    for(const [name,story,region,dialog] of [
      ["progress","pages-progress-design-candidate--compact-visual-review","Chapter progress list","Chapter filters"],
      ["resources","pages-resources-preview--compact-visual-review","Resource results","Resource filters"],
    ]){
      const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
      try{
        await page.goto("http://127.0.0.1:"+address.port+"/iframe.html?id="+story+"&viewMode=story&globals=theme:light",{waitUntil:"networkidle"});
        await page.getByRole("region",{name:region}).waitFor({state:"visible"});
        await page.evaluate(()=>document.fonts.ready);
        if(name==="resources"){
          const documents=page.locator('[data-slot="card"] a[aria-label^="Questions"],[data-slot="card"] a[aria-label^="Answers"]');
          if(await documents.count()!==2) throw Error("Expected both document links");
          for(const link of await documents.all()){
            const box=await link.boundingBox();
            if(!box||box.width<64||box.height<80||box.x<0||box.x+box.width>width) throw Error("Collapsed or clipped document thumbnail at "+width+"px: "+JSON.stringify(box));
          }
        }
        await page.screenshot({path:resolve(output,name+"-"+width+".png")});
        const trigger=page.getByRole("button",{name:"Show filters"});
        await trigger.click();
        const sheet=page.getByRole("dialog",{name:dialog});
        await sheet.waitFor({state:"visible"});
        await page.screenshot({path:resolve(output,name+"-"+width+"-filters.png")});
        await sheet.getByRole("button",{name:"Done"}).click();
        await sheet.waitFor({state:"hidden"});
      } finally { await page.close(); }
    }
  }
} finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
