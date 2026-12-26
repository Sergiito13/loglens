import { describe, expect, it } from 'vitest';
import { detectLogFormat } from './detectLogFormat';
import { mongoRecord } from '../parsers/fixtures/mongodbJsonFixture';
import { catalinaFixture } from '../parsers/fixtures/tomcatCatalinaFixture';
import { redisRows } from '../parsers/fixtures/redisServerFixture';
import { processLogFile } from '../processing/processLogFile';
import { getEditorAdapter } from '../../editor/adapters/registry';

describe('MongoDB, Redis and Catalina registry integration', () => {
  it('distinguishes both native formats and rejects a recognizable mixed file', () => {
    const mongodb = mongoRecord();
    const redis = redisRows.join('\n');
    expect(detectLogFormat(mongodb).format).toBe('mongodb-json');
    expect(detectLogFormat(redis).format).toBe('redis-server');
    expect(detectLogFormat(redis + '\n' + mongodb).format).toBe('unknown');
    expect(detectLogFormat(catalinaFixture).format).toBe('tomcat-catalina');
    expect(detectLogFormat(catalinaFixture + '\n' + mongodb).format).toBe('unknown');
    expect(detectLogFormat(redis + '\n' + catalinaFixture).format).toBe('unknown');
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
    const catalina = await processLogFile(new File([catalinaFixture], 'catalina.out'));
    expect(catalina.tomcatCatalina).toBeDefined();
    expect(catalina.redisServer).toBeUndefined();
    expect(catalina.mongodbJson).toBeUndefined();
    expect(catalina.reportAnalysis).toMatchObject({ errorCount: 1, hasZonelessDates: true });
    expect(getEditorAdapter('tomcat-catalina').format).toBe('tomcat-catalina');
    expect(mongo.tomcatCatalina).toBeUndefined();
    expect(redis.tomcatCatalina).toBeUndefined();
  });
});