import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const html = path.resolve(here, '..', '奶龙突击队-运输船.html');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox','--allow-file-access-from-files','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.goto('file:///' + html.replace(/\\/g,'/'), { waitUntil: 'load' });
await new Promise(r=>setTimeout(r,2000));
const r = await page.evaluate(() => {
  const g = window.__game; g.start(); g.teleport(0, 30, 0, 0); g.stepTime(0.2);
  g.bubble();
  const samples=[];
  for (let i=0;i<8;i++){ g.stepTime(0.25); const gr=g.grenades[0]; samples.push(gr?{x:+gr.x.toFixed(1),y:+gr.y.toFixed(1),z:+gr.z.toFixed(1),fuse:+gr.fuse.toFixed(2)}:null); }
  return { playerZ: g.player.z, samples };
});
console.log(JSON.stringify(r,null,1));
await browser.close();
