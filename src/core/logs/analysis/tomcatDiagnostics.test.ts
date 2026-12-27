import { describe, expect, it } from 'vitest';
import { processLogFile } from '../processing/processLogFile';
import { getEditorAdapter } from '../../editor/adapters/registry';
import { scanMatches } from '../../editor/relatedIndex';
import { catalinaError, catalinaInfo, catalinaTrace, catalinaWarning } from '../parsers/fixtures/tomcatCatalinaFixture';
import { TomcatDiagnostics } from './tomcatDiagnostics';

describe('Tomcat native incident diagnostics', () => {
  it('finds exact logical event headers by trace, thread and wall-clock range', async () => {
    const file = new File([[catalinaInfo, catalinaError, ...catalinaTrace, catalinaWarning, 'bad'].join('\n')], 'catalina.out');
    const result = await processLogFile(file, { maxStoredEntries: 0 });
    const data = result.tomcatCatalina!.dashboard.tomcat!;
    expect(result.invalidLines).toBe(1);
    expect(data.threads).toEqual([{name:'http-nio-8080-exec-1',severe:1,warning:0},{name:'main',severe:0,warning:1}]);
    expect(data.latest.map(e=>[e.line,e.endLine])).toEqual([[7,7],[2,6]]);
    const adapter = getEditorAdapter('tomcat-catalina');
    const match = (filters:Record<string,string>) => scanMatches(file,{problem:null,text:'',filters},adapter);
    expect(await match({tcRecord:'valid'})).toEqual([1,2,7]);
    expect(await match({tcRecord:'trace'})).toEqual([2]);
    expect(await match({tcRecord:'incident',tcThread:'main'})).toEqual([7]);
    const start=Date.parse('2026-12-13T10:11:13Z');
    expect(await match({tcRecord:'incident',tcWindow:start+':'+(start+1000)})).toEqual([2]);
  });

  it('keeps clean and empty diagnostics empty, and bounds the distinct threads', async () => {
    expect(new TomcatDiagnostics().result()).toEqual({threads:[],omittedThreads:0,latest:[]});
    const clean = await processLogFile(new File([catalinaInfo],'catalina.out'));
    expect(clean.tomcatCatalina?.dashboard.tomcat).toEqual({threads:[],omittedThreads:0,latest:[]});
    const file=new File([Array.from({length:260},(_,i)=>catalinaWarning.replace('[main]','[worker-'+i+']')).join('\n')],'catalina.out');
    const result=await processLogFile(file,{maxStoredEntries:0});
    expect(result.tomcatCatalina?.events).toBe(260);
    expect(result.tomcatCatalina?.dashboard.tomcat).toMatchObject({omittedThreads:4});
    expect(result.tomcatCatalina?.dashboard.tomcat?.threads).toHaveLength(10);
    expect(result.tomcatCatalina?.dashboard.tomcat?.latest).toHaveLength(8);
  });
});