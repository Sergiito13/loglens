import type { LogEntry } from '../parsers/types';
import { isElasticsearchError } from '../parsers/elasticsearchServer.parser';

type NodeScope = [string,string,string|null,string|null];
function scopeText(value:unknown):value is string {
  return typeof value==='string' && value.length>0 && value.length<=512 && !/[\r\n\t]/u.test(value);
}
export function elasticsearchNodeScope(entry:LogEntry):NodeScope|null {
  const {cluster,node,clusterUuid,nodeId}=entry.metadata;
  if(!scopeText(cluster)||!scopeText(node))return null;
  if(clusterUuid!==undefined&&clusterUuid!==''&&!scopeText(clusterUuid))return null;
  if(nodeId!==undefined&&nodeId!==''&&!scopeText(nodeId))return null;
  const scope:NodeScope=[cluster,node,scopeText(clusterUuid)?clusterUuid:null,scopeText(nodeId)?nodeId:null];
  return JSON.stringify(scope).length<=4200?scope:null;
}
export function elasticsearchScopeKey(value:string):NodeScope|null {
  if(value.length>4200)return null;
  try {
    const scope:unknown=JSON.parse(value);
    if(!Array.isArray(scope)||scope.length!==4||!scopeText(scope[0])||!scopeText(scope[1])||
      !(scope[2]===null||scopeText(scope[2]))||!(scope[3]===null||scopeText(scope[3]))||JSON.stringify(scope)!==value)return null;
    return scope as NodeScope;
  }catch{return null;}
}
export interface ElasticsearchNodeGroup {
  key:string;scope:NodeScope;count:number;errors:number;warnings:number;firstLine:number;
}
export interface ElasticsearchGroup { name: string; count: number; errors: number; firstLine: number }
export interface ElasticsearchError { line: number; timestamp: string; level: string; message: string; cluster?: string; node?: string; logger?: string; exceptionType?: string }
type Dimension = 'cluster' | 'node' | 'logger' | 'exceptionType';
export interface ElasticsearchSummary {
  events: number;
  errors: number;
  warnings: number;
  exceptionEvents: number;
  levels: ElasticsearchGroup[];
  groups: Record<Dimension, ElasticsearchGroup[]>;
  omitted: Record<Dimension, number>;
  missing: Record<Dimension, number>;
  latestErrors: ElasticsearchError[];
  nodeScopes: ElasticsearchNodeGroup[];
  omittedScopes: number;
  missingScopes: number;
}
const dimensions = ['cluster', 'node', 'logger', 'exceptionType'] as const;
const MAX_GROUPS = 500;
const MAX_RECENT = 10;
const MAX_GROUP_CHARS = 512;

function rank(groups: Map<string, ElasticsearchGroup>): ElasticsearchGroup[] {
  return [...groups.values()].sort((a, b) => b.errors - a.errors || b.count - a.count || a.firstLine - b.firstLine);
}
function add(groups: Map<string, ElasticsearchGroup>, name: string, entry: LogEntry, error: boolean): boolean {
  if (name.length > MAX_GROUP_CHARS || /[\r\n\t]/u.test(name)) return false;
  const group = groups.get(name);
  if (group) {
    group.count++;
    if (error) group.errors++;
  } else {
    if (groups.size >= MAX_GROUPS) return false;
    groups.set(name, { name, count: 1, errors: error ? 1 : 0, firstLine: entry.lineNumber });
  }
  return true;
}

export class ElasticsearchAggregator {
  private events = 0;
  private errors = 0;
  private warnings = 0;
  private exceptionEvents = 0;
  private readonly levels = new Map<string, ElasticsearchGroup>();
  private readonly groups = {
    cluster: new Map<string, ElasticsearchGroup>(), node: new Map<string, ElasticsearchGroup>(),
    logger: new Map<string, ElasticsearchGroup>(), exceptionType: new Map<string, ElasticsearchGroup>(),
  };
  private readonly omitted = { cluster: 0, node: 0, logger: 0, exceptionType: 0 };
  private readonly missing = { cluster: 0, node: 0, logger: 0, exceptionType: 0 };
  private readonly nodeScopes=new Map<string,ElasticsearchNodeGroup>();
  private omittedScopes=0;
  private missingScopes=0;
  private readonly latestErrors: ElasticsearchError[] = [];

  add(entry: LogEntry): void {
    this.events++;
    const error = isElasticsearchError(entry.level);
    if (error) this.errors++;
    if (entry.level === 'WARN') this.warnings++;
    if (typeof entry.metadata.exceptionType === 'string' && entry.metadata.exceptionType) this.exceptionEvents++;
    add(this.levels, entry.level, entry, error);
    const scope=elasticsearchNodeScope(entry);
    if(!scope)this.missingScopes++;
    else {
      const key=JSON.stringify(scope);
      const group=this.nodeScopes.get(key);
      if(group){group.count++;if(error)group.errors++;if(entry.level==='WARN')group.warnings++;}
      else if(this.nodeScopes.size<MAX_GROUPS)this.nodeScopes.set(key,{key,scope,count:1,errors:error?1:0,warnings:entry.level==='WARN'?1:0,firstLine:entry.lineNumber});
      else this.omittedScopes++;
    }
    for (const dimension of dimensions) {
      const name = entry.metadata[dimension];
      if (typeof name !== 'string' || !name) this.missing[dimension]++;
      else if (!add(this.groups[dimension], name, entry, error)) this.omitted[dimension]++;
    }
    if (error && entry.timestamp) {
      this.latestErrors.push({ line: entry.lineNumber, timestamp: entry.timestamp, level: entry.level, message: entry.message.slice(0,MAX_GROUP_CHARS),
        ...Object.fromEntries(['cluster','node','logger','exceptionType'].flatMap(key=>typeof entry.metadata[key]==='string'?[[key,String(entry.metadata[key]).slice(0,MAX_GROUP_CHARS)]]:[])) });
      this.latestErrors.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.line - a.line);
      if (this.latestErrors.length > MAX_RECENT) this.latestErrors.pop();
    }
  }

  result(): ElasticsearchSummary {
    return {
      events: this.events, errors: this.errors, warnings: this.warnings, exceptionEvents: this.exceptionEvents,
      levels: rank(this.levels),
      groups: {
        cluster: rank(this.groups.cluster).slice(0, 12), node: rank(this.groups.node).slice(0, 12),
        logger: rank(this.groups.logger).slice(0, 12), exceptionType: rank(this.groups.exceptionType).slice(0, 12),
      },
      nodeScopes:[...this.nodeScopes.values()].sort((a,b)=>b.errors-a.errors||b.warnings-a.warnings||b.count-a.count||a.firstLine-b.firstLine).slice(0,12), omittedScopes:this.omittedScopes, missingScopes:this.missingScopes,
      omitted: { ...this.omitted }, missing: { ...this.missing }, latestErrors: [...this.latestErrors],
    };
  }
}
