import {chromium} from '../web/node_modules/playwright/index.mjs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url)),external=process.env.GENARCH_TEST_BASE,base=external||'http://127.0.0.1:4396';
const server=external?null:spawn(process.execPath,[path.join(root,'deploy/static-server.mjs')],{env:{...process.env,DIST_DIR:path.join(root,'web/dist'),PORT:'4396'},stdio:['ignore','pipe','pipe']});
let browser;
try{if(server)await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});browser=await chromium.launch({channel:'chrome',headless:true});
for(const width of [360,390,820,1024,1440]) {
  const ctx=await browser.newContext({viewport:{width,height:950},serviceWorkers:'block',reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/');await page.getByTestId('customer-home').waitFor({timeout:25000});
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Colour theme').selectOption('light');
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  await page.reload();await page.getByTestId('customer-home').waitFor();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  assert.equal(await page.getByLabel('Colour theme').inputValue(),'light');
  await page.getByLabel('Colour theme').selectOption('dark');
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  await page.getByRole('button',{name:'Back to home',exact:true}).click();
  await page.getByRole('button',{name:'Try a sample room',exact:true}).click();
  await page.getByTestId('studio').waitFor();
  assert.equal(await page.locator('#app').evaluate(el=>el.scrollWidth>el.clientWidth),false,'studio must fit viewport');
  assert.equal(await page.getByRole('link',{name:/development lab/i}).count(),0);
  assert.ok((await page.getByTestId('preview-nav').boundingBox()).y<2,'navigation must stay at the top');
  await page.locator('.catbar button.cat').first().click();
  const panel=page.getByTestId('panel');await panel.waitFor();
  const bounds=await panel.boundingBox();
  assert.ok(bounds.x>=-1 && bounds.x+bounds.width<=width+1,'material editor must fit viewport');
  // Follow the real catalogue steps through a complete material choice.
  for(let step=0;step<8 && await panel.isVisible();step++) {
    await panel.locator('.grid .tile').first().click();await page.waitForTimeout(1000);
  }
  await panel.waitFor({state:'hidden'});
  assert.ok(Number(await page.getByTestId('strip-count').innerText())>0,'material choice must update design');
  await page.getByRole('button',{name:'Create AI design',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Create a room design'});
  await dialog.getByLabel('What would you change?').fill('A warmer room with natural finishes.');
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Upload photo',exact:true}).click();
  await page.getByTestId('welcome').waitFor();
  assert.ok(await page.getByTestId('custom-card').isVisible());
  assert.equal(await page.getByTestId('file-photo').count(),1);
  await page.goto(base+'/development');
  await page.getByRole('heading',{name:'Private development lab'}).waitFor();
  assert.equal(errors.length,0,errors.join('; '));await ctx.close();
}
console.log('Studio passed at five phone/tablet/desktop widths: themes, top navigation, no overflow, complete material selection, AI dialog, upload entry and locked lab.');
}finally{await browser?.close();server?.kill();}
