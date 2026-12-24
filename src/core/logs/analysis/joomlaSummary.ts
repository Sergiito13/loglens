import { isJoomlaError } from '../parsers/joomlaSyntax';
import type { LogEntry } from '../parsers/types';

export interface JoomlaGroup {
  name: string;
  count: number;
  errors: number;
  firstLine: number;
}

export interface JoomlaSummary {
  events: number;
  errors: number;
  warnings: number;
  levels: JoomlaGroup[];
  categories: JoomlaGroup[];
  omittedCategories: number;
  missingCategories: number;
  latestErrors: Array<{ line: number; timestamp: string; level: string; message: string }>;
}

const MAX_CATEGORIES = 500;
const MAX_RECENT = 10;

export class JoomlaAggregator {
  private events = 0;
  private errors = 0;
  private warnings = 0;
  private omittedCategories = 0;
  private missingCategories = 0;
  private readonly levels = new Map<string, JoomlaGroup>();
  private readonly categories = new Map<string, JoomlaGroup>();
  private readonly latestErrors: JoomlaSummary['latestErrors'] = [];

  add(entry: LogEntry): void {
    this.events++;
    const error = isJoomlaError(entry.level);
    if (error) this.errors++;
    if (entry.level === 'WARNING') this.warnings++;
    this.addGroup(this.levels, entry.level, entry.lineNumber, error);
    const category = entry.metadata.category;
    if (typeof category !== 'string') this.missingCategories++;
    else if (category.length > 512 || (!this.categories.has(category) && this.categories.size >= MAX_CATEGORIES)) this.omittedCategories++;
    else this.addGroup(this.categories, category, entry.lineNumber, error);
    if (error && entry.timestamp) {
      this.latestErrors.push({ line: entry.lineNumber, timestamp: entry.timestamp, level: entry.level, message: entry.message.slice(0, 512) });
      this.latestErrors.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.line - a.line);
      if (this.latestErrors.length > MAX_RECENT) this.latestErrors.pop();
    }
  }

  private addGroup(groups: Map<string, JoomlaGroup>, name: string, line: number, error: boolean): void {
    const current = groups.get(name);
    if (current) { current.count++; if (error) current.errors++; }
    else groups.set(name, { name, count: 1, errors: error ? 1 : 0, firstLine: line });
  }

  result(): JoomlaSummary {
    const ordered = (groups: Map<string, JoomlaGroup>) => [...groups.values()].sort((a, b) => b.errors - a.errors || b.count - a.count || a.firstLine - b.firstLine);
    return {
      events: this.events, errors: this.errors, warnings: this.warnings, omittedCategories: this.omittedCategories,
      missingCategories: this.missingCategories, levels: ordered(this.levels),
      categories: ordered(this.categories).slice(0, 12), latestErrors: this.latestErrors,
    };
  }
}
