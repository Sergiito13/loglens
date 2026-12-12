import { laravelExceptionKey, type LaravelExceptionIdentity } from '../parsers/laravelException';

export const LARAVEL_EXCEPTION_GROUP_LIMIT = 500;
const MAX_GROUP_IDENTITY_CHARS = 2048;

export interface LaravelExceptionGroup extends LaravelExceptionIdentity {
  count: number;
  levelCounts: Record<string, number>;
}

export class LaravelExceptionRanking {
  private readonly groups = new Map<string, LaravelExceptionGroup>();
  private omittedEvents = 0;

  add(identity: LaravelExceptionIdentity, level: string) {
    if (identity.exceptionClass.length + (identity.location?.path.length ?? 0) > MAX_GROUP_IDENTITY_CHARS) {
      this.omittedEvents++;
      return;
    }
    const key = laravelExceptionKey(identity);
    let group = this.groups.get(key);
    if (!group) {
      if (this.groups.size >= LARAVEL_EXCEPTION_GROUP_LIMIT) {
        this.omittedEvents++;
        return;
      }
      group = { ...identity, count: 0, levelCounts: {} };
      this.groups.set(key, group);
    }
    group.count++;
    group.levelCounts[level] = (group.levelCounts[level] ?? 0) + 1;
  }

  result() {
    return { groups: [...this.groups.values()], omittedEvents: this.omittedEvents };
  }
}
