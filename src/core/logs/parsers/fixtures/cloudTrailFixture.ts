/** Invented fields and identifiers. Never use downloaded account activity for tests. */
export const cloudTrailRecord = {
  eventVersion: '1.09', eventID: 'fixture-event-id', eventSource: 'sample.amazonaws.com',
  eventName: 'DescribeSample', awsRegion: 'example-1', eventTime: '2026-12-27T10:00:00Z',
  userIdentity: { type: 'IAMUser', principalId: 'private-test-identity' },
  requestParameters: { fixture: 'private-test-request' },
};
export const cloudTrailSample = JSON.stringify({ Records: [
  cloudTrailRecord, false,
  { ...cloudTrailRecord, eventID: 'fixture-event-id-2', eventName: 'ReadSample', errorCode: 'SampleDenied', errorMessage: 'private-test-error' },
] }, null, 2);

