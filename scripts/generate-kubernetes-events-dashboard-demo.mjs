import { writeFileSync } from 'node:fs';
const items=[];
const now=Date.parse('2026-12-27T09:00:00Z');
const definitions=[
 ['Warning','BackOff','production','Pod','checkout-api-756c9d4db-nx4pq','Back-off restarting failed container checkout in pod checkout-api',78],
 ['Warning','Unhealthy','production','Pod','checkout-api-756c9d4db-nx4pq','Readiness probe failed: HTTP probe failed with statuscode: 503',42],
 ['Warning','FailedScheduling','production','Pod','reports-worker-6bb8cd-m8kvp','0/5 nodes are available: 2 Insufficient memory, 3 Insufficient cpu.',13],
 ['Warning','FailedMount','data','Pod','postgres-0','MountVolume.SetUp failed for volume data: timed out waiting for the condition',8],
 ['Warning','Failed','staging','Pod','catalog-web-6cbf78-vr55x','Failed to pull image registry.example.invalid/catalog:missing',6],
 ['Warning','BackOff','staging','Pod','catalog-web-6cbf78-vr55x','Back-off pulling image registry.example.invalid/catalog:missing',22],
 ['Warning','Unhealthy','production','Pod','payments-api-78c6b7-ss42q','Liveness probe failed: context deadline exceeded',19],
 ['Warning','FailedScheduling','batch','Pod','nightly-import-294512','0/5 nodes are available: 5 Insufficient cpu.',3],
 ['Warning','FailedAttachVolume','data','Pod','postgres-0','AttachVolume.Attach failed: volume is already attached to another node',2],
 ['Warning','Evicted','batch','Pod','old-report-2910','The node was low on resource: ephemeral-storage.',1],
 ['Warning','NodeNotReady','','Node','worker-03','Node worker-03 status is now: NodeNotReady',1],
 ['Warning','BackOff','production','Pod','checkout-api-756c9d4db-qh2rt','Back-off restarting failed container checkout',31],
 ['Normal','Scheduled','production','Pod','checkout-api-756c9d4db-nx4pq','Successfully assigned production/checkout-api to worker-01',1],
 ['Normal','Pulled','production','Pod','checkout-api-756c9d4db-nx4pq','Container image already present on machine',1],
 ['Normal','Created','production','Pod','checkout-api-756c9d4db-nx4pq','Created container checkout',2],
 ['Normal','Started','production','Pod','checkout-api-756c9d4db-nx4pq','Started container checkout',2],
 ['Normal','Scheduled','data','Pod','postgres-0','Successfully assigned data/postgres-0 to worker-02',1],
 ['Normal','SuccessfulAttachVolume','data','Pod','postgres-0','AttachVolume.Attach succeeded for volume postgres-data',1],
 ['Normal','ScalingReplicaSet','production','Deployment','checkout-api','Scaled up replica set checkout-api-756c9d4db from 2 to 4',1],
 ['Normal','Pulled','staging','Pod','frontend-7bd44f-kb4zv','Successfully pulled image registry.example.invalid/frontend:2026.12',1],
 ['Normal','Started','staging','Pod','frontend-7bd44f-kb4zv','Started container frontend',1],
 ['Normal','NodeReady','','Node','worker-03','Node worker-03 status is now: NodeReady',1],
];
for (const [type,reason,namespace,kind,name,message,count] of definitions) {
 const i=items.length;
 const first=new Date(now+i*90000).toISOString();
 const last=new Date(now+i*90000+(count-1)*30000).toISOString();
 items.push({apiVersion:'v1',kind:'Event',metadata:{name:name+'.'+(10000+i).toString(16),namespace:namespace||'default',creationTimestamp:first},
 involvedObject:{kind,name,...(namespace?{namespace}:{namespace:''})},type,reason,message,source:{component:reason==='FailedScheduling'?'default-scheduler':'kubelet'},firstTimestamp:first,lastTimestamp:last,count});
}
writeFileSync(new URL('../docs/examples/kubernetes-events-dashboard-demo.json',import.meta.url),JSON.stringify({apiVersion:'v1',kind:'EventList',metadata:{},items},null,2)+'\n');
