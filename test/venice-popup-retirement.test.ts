import {expect,it} from 'vitest';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
// @ts-expect-error The shared packaging entry is ESM JavaScript.
import {stageFirefoxExtension} from '../scripts/stage-firefox-extension.mjs';
const root=process.cwd(),extension=path.join(root,'extension');
it('removes the retired action page and script without losing the declared popup dependencies',async()=>{
  for(const name of ['popup.html','popup.js'])expect(await fs.stat(path.join(extension,name)).catch(()=>null)).toBeNull();
  const manifest=JSON.parse(await fs.readFile(path.join(extension,'manifest.json'),'utf8'));
  expect(manifest.action.default_popup).toBe('venice-popup.html');
  const html=await fs.readFile(path.join(extension,manifest.action.default_popup),'utf8');
  const dependencies=[...html.matchAll(/\b(?:src|href)="([^"#]+)"/g)].map(match=>match[1]!);
  expect(dependencies).toEqual(expect.arrayContaining(['popup.css','i18n.js','popup-shell.js','venice-popup.js','icons/icon48.png']));
  for(const name of dependencies)expect((await fs.stat(path.join(extension,name))).isFile(),name).toBe(true);
});
it('removes only the obsolete popup catalog namespace, keeping all locales and Venice labels',async()=>{
  const locales=(await fs.readdir(path.join(extension,'_locales'))).sort();expect(locales).toHaveLength(13);
  const english=JSON.parse(await fs.readFile(path.join(extension,'_locales/en/messages.json'),'utf8'));
  for(const locale of locales){
    const catalog=JSON.parse(await fs.readFile(path.join(extension,'_locales',locale,'messages.json'),'utf8'));
    expect(Object.keys(catalog).filter(key=>key.startsWith('popup_')),locale).toEqual([]);
    expect(catalog.extension_name,locale).toBeDefined();
    expect(catalog.extension_action_title ?? english.extension_action_title,locale).toBeDefined();
  }
  for(const locale of ['en','ja']){
    const catalog=JSON.parse(await fs.readFile(path.join(extension,'_locales',locale,'messages.json'),'utf8'));
    expect(catalog.venice_popup_found).toBeDefined();expect(catalog.venice_popup_refresh).toBeDefined();
  }
});
it('stages the real Firefox artifact with the shared shell and no retired files',async()=>{
  const output=path.join(root,'release','venice-popup-retirement-'+randomUUID());
  try{
    await stageFirefoxExtension(output);
    for(const name of ['popup.html','popup.js'])expect(await fs.stat(path.join(output,name)).catch(()=>null)).toBeNull();
    for(const name of ['venice-popup.html','venice-popup.js','popup-shell.js','popup.css','i18n.js'])expect(await fs.readFile(path.join(output,name),'utf8')).toBe(await fs.readFile(path.join(extension,name),'utf8'));
  }finally{await fs.rm(output,{recursive:true,force:true});}
});
