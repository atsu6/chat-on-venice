import { expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const read=(path:string)=>readFileSync(path,'utf8');
const documents=['README.md','README.ja.md','docs/README.md','docs/venice-getting-started.md','docs/github-description.md'];
it('keeps both README entry points on the Venice fork rather than the original product installer',()=>{
  for(const name of ['README.md','README.ja.md']){
    const text=read(name);expect(text).toContain('Chat On Venice');expect(text).toContain('docs/venice-getting-started.md');expect(text).toContain('outputs/dev-runtime');expect(text).toContain('CLF_BRIDGE_PORTS=8766');
    expect(text).not.toMatch(/chat-on-steroids\/releases\/.*download/);expect(text).not.toContain('readme-hero.svg');expect(text).not.toContain('docs/images/demo.gif');
  }
});
it('resolves all local Markdown and HTML links in the public entry documents',()=>{
  let checked=0;
  for(const name of documents){
    const text=read(name);const links=[...text.matchAll(/\]\(([^\s)]+)\)/g),...text.matchAll(/\b(?:href|src)="([^"]+)"/g)];
    for(const match of links){const link=match[1]!;if(/^(?:https?:|#)/.test(link))continue;const target=resolve(dirname(name),decodeURIComponent(link.split(/[?#]/)[0]!));expect(existsSync(target),name+' -> '+link).toBe(true);checked++;}
  }
  expect(checked).toBeGreaterThan(25);
  for(const lang of ['en','ja']){const image=`docs/images/venice-quick-start-${lang}.png`;expect(readFileSync(image).subarray(0,8)).toEqual(Buffer.from([137,80,78,71,13,10,26,10]));expect(statSync(image).size).toBeGreaterThan(10000);}
});
it('keeps the published GitHub About copy aligned with package description without changing product identity',()=>{
  const pkg=JSON.parse(read('package.json'));const draft=read('docs/github-description.md');const about=/```text\n([^\n]+)\n```/.exec(draft)![1]!;
  expect(about).toBe(pkg.description);expect(about.length).toBeLessThanOrEqual(350);expect(about).toContain('Venice');expect(about).not.toContain('ChatGPT');
  expect(pkg.homepage).toBe('https://github.com/totec448-spec/chat-on-steroids'); expect(draft).toContain('atsu6/chat-on-venice');expect(draft).toContain('Aboutの説明だけを掲載済み');expect(draft).toContain('WebsiteとTopicsは候補のまま、未変更');
  const builder=read('electron-builder.yml');expect(builder).toMatch(/^productName: Chat On Steroids$/m);expect(builder).toMatch(/^appId: com\.chatonsteroids\.app$/m);
});
it('explains remote data, unrestricted shell scope, device limitations and the held transport',()=>{
  const english=read('README.md');expect(english).toContain('can be sent to Venice');expect(english).toContain('not confined to the selected folders');expect(english).toContain('Windows/Linux');expect(english).toContain('on hold');expect(english).toContain('read-only');
  const guide=read('docs/venice-getting-started.md');expect(guide).toContain('最大送信数を2');expect(guide).toContain('Webページ');expect(guide).toContain('書き込み・コマンド実行・画面の読み取りはOFF');expect(guide).toContain('回答完了と許可の終了は別');
});
