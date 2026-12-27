import { isJoomlaError } from '../parsers/joomlaSyntax';
import { isJoomlaIncident, joomlaCategoryAllowed, joomlaIncidentKey } from './joomlaDiagnostics';
import type { LogEntry } from '../parsers/types';

export interface JoomlaGroup {
  name: string;
  count: number;
  errors: number;
  warnings: number;
  firstLine: number;
}
export interface JoomlaIncidentGroup {
  key: string;
  level: string;
  category: string | null;
  message: string;
  count: number;
  firstLine: number;
  lastLine: number;
  firstTime: string;
  lastTime: string;
}
export interface JoomlaSummary {
  events: number;
  errors: number;
  warnings: number;
  levels: JoomlaGroup[];
  categories: JoomlaGroup[];
  omittedCategories: number;
  missingCategories: number;
  incidents: JoomlaIncidentGroup[];
  omittedIncidents: number;
  latestErrors: Array<{ line: number; timestamp: string; level: string; message: string; category: string | null }>;
}

const MAX_GROUPS = 500;
const MAX_RECENT = 10;

export class JoomlaAggregator {
  private events = 0;
  private errors = 0;
  private warnings = 0;
  private omittedCategories = 0;
  private missingCategories = 0;
  private omittedIncidents = 0;
  private readonly levels = new Map<string, JoomlaGroup>();
  private readonly categories = new Map<string, JoomlaGroup>();
  private readonly incidents = new Map<string, JoomlaIncidentGroup>();
  private readonly latestErrors: JoomlaSummary['latestErrors'] = [];

  add(entry: LogEntry): void {
    this.events++;
    const error = isJoomlaError(entry.level);
    const warning = entry.level === 'WARNING';
    if (error) this.errors++;
    if (warning) this.warnings++;
    this.addGroup(this.levels, entry.level, entry.lineNumber, error, warning);
    const category = typeof entry.metadata.category === 'string' ? entry.metadata.category : null;
    if (category === null) this.missingCategories++;
    else if (!joomlaCategoryAllowed(category) || (!this.categories.has(category) && this.categories.size >= MAX_GROUPS)) this.omittedCategories++;
    else this.addGroup(this.categories, category, entry.lineNumber, error, warning);
    if (isJoomlaIncident(entry.level) && entry.timestamp) this.addIncident(entry, category, entry.timestamp);
    if (error && entry.timestamp) {
      this.latestErrors.push({ line: entry.lineNumber, timestamp: entry.timestamp, level: entry.level, message: entry.message.slice(0, 512),
        category: category?.slice(0, 512) ?? null });
      this.latestErrors.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.line - a.line);
      if (this.latestErrors.length > MAX_RECENT) this.latestErrors.pop();
    }
  }

  private addGroup(groups: Map<string, JoomlaGroup>, name: string, line: number, error: boolean, warning: boolean): void {
    const current = groups.get(name);
    if (current) { current.count++; if (error) current.errors++; if (warning) current.warnings++; }
    else groups.set(name, { name, count: 1, errors: error ? 1 : 0, warnings: warning ? 1 : 0, firstLine: line });
  }

  private addIncident(entry: LogEntry, category: string | null, time: string) {
    const key = joomlaIncidentKey(entry);
    if (!key || (!this.incidents.has(key) && this.incidents.size >= MAX_GROUPS)) {
      this.omittedIncidents++;
      return;
    }
    const group = this.incidents.get(key);
    if (group) {
      group.count++;
      group.lastLine = entry.lineNumber;
      if (time < group.firstTime) group.firstTime = time;
      if (time > group.lastTime) group.lastTime = time;
    } else this.incidents.set(key, { key, level: entry.level, category, message: entry.message, count: 1,
      firstLine: entry.lineNumber, lastLine: entry.lineNumber, firstTime: time, lastTime: time });
  }

  result(): JoomlaSummary {
    const ordered = (groups: Map<string, JoomlaGroup>) => [...groups.values()].sort((a, b) => b.errors - a.errors || b.count - a.count || a.firstLine - b.firstLine);
    return {
      events: this.events, errors: this.errors, warnings: this.warnings, omittedCategories: this.omittedCategories,
      missingCategories: this.missingCategories, levels: ordered(this.levels),
      categories: ordered(this.categories).slice(0, 12), latestErrors: [...this.latestErrors],
      incidents: [...this.incidents.values()].sort((a, b) => b.count - a.count || a.firstLine - b.firstLine).slice(0, 12),
      omittedIncidents: this.omittedIncidents,
    };
  }
}
