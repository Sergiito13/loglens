import { describe, expect, it } from 'vitest';
import { detectLogFormat } from './detectLogFormat';
import { mongoRecord } from '../parsers/fixtures/mongodbJsonFixture';
import { redisRows } from '../parsers/fixtures/redisServerFixture';
import { processLogFile } from '../processing/processLogFile';
import { getEditorAdapter } from '../../editor/adapters/registry';

describe('MongoDB and Redis registry integration', () => {
  it('distinguishes both native formats and rejects a recognizable mixed file', () => {
    const mongodb = mongoRecord();
    const redis = redisRows.join('\n');
    expect(detectLogFormat(mongodb).format).toBe('mongodb-json');
    expect(detectLogFormat(redis).format).toBe('redis-server');
    expect(detectLogFormat(redis + '\n' + mongodb).format).toBe('unknown');
  });

  it('keeps processing summaries, clocks and editors independent', async () => {
    const mongo = await processLogFile(new File([mongoRecord({ s: 'E' })], 'mongod.log'));
    const redis = await processLogFile(new File([redisRows.join('\n')], 'redis.log'));
    expect(mongo.mongodbJson).toBeDefined();
    expect(mongo.redisServer).toBeUndefined();
    expect(mongo.reportAnalysis).toMatchObject({ errorCount: 1, hasZonelessDates: false });
    expect(redis.redisServer).toBeDefined();
    expect(redis.mongodbJson).toBeUndefined();
    expect(redis.reportAnalysis).toMatchObject({ errorCount: 0, hasZonelessDates: true });
    expect(getEditorAdapter('mongodb-json').format).toBe('mongodb-json');
    expect(getEditorAdapter('redis-server').format).toBe('redis-server');
  });
});