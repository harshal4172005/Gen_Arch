import {chromium} from '../web/node_modules/playwright/index.mjs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url)),external=process.env.GENARCH_TEST_BASE,base=external||'http://127.0.0.1:4396';
const server=external?null:spawn(process.execPath,[path.join(root,'deploy/static-server.mjs')],{env:{...process.env,DIST_DIR:path.join(root,'web/dist'),PORT:'4396'},stdio:['ignore','pipe','pipe']});
let browser;
try{if(server)await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});browser=await chromium.launch({channel:'chrome',headless:true});
for(const width of [390,820,1440]){const ctx=await browser.newContext({viewport:{width,height:950},serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/');await page.getByTestId('studio').waitFor({timeout:25000});await page.getByLabel('Colour theme').selectOption('light');await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');await page.reload();await page.getByTestId('studio').waitFor();assert.equal(await page.getByLabel('Colour theme').inputValue(),'light');await page.getByLabel('Colour theme').selectOption('dark');await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');assert.ok(await page.getByRole('button',{name:'Upload photo',exact:true}).isVisible());await page.getByRole('link',{name:/Development lab/}).click();await page.getByRole('heading',{name:'The next perspective.'}).waitFor();assert.equal(errors.length,0,errors.join('; '));await ctx.close();}
console.log('Main GenArch editor passed at phone, tablet and desktop widths: room opens without sign-in, both themes work/persist, upload entry and development hub are accessible.');
}finally{await browser?.close();server?.kill();}
