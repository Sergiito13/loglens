import {writeFileSync} from 'node:fs';
const rows=[];
const base=Date.parse('2026-12-27T09:00:00Z');
const nodes=[
 {cluster:'search-demo',uuid:'demo-search-1',node:'data-01',id:'demo-a01'},
 {cluster:'search-demo',uuid:'demo-search-1',node:'data-02',id:'demo-a02'},
 {cluster:'search-demo',uuid:'demo-search-1',node:'master-01',id:'demo-a03'},
 {cluster:'analytics-demo',uuid:'demo-analytics-1',node:'data-01',id:'demo-b01'},
];
function add(sec,n,level,logger,message,error){
 rows.push({'@timestamp':new Date(base+sec*1000).toISOString(),'log.level':level,'ecs.version':'1.2.0','service.name':'ES_ECS',
   'event.dataset':'elasticsearch.server','process.thread.name':'elasticsearch['+n.node+'][generic][T#1]',
   'log.logger':logger,'elasticsearch.cluster.name':n.cluster,'elasticsearch.cluster.uuid':n.uuid,
   'elasticsearch.node.name':n.node,'elasticsearch.node.id':n.id,message,
   ...(error?{'error.type':error,'error.message':message,'error.stack_trace':error+': '+message+'\n\tat demo.Synthetic.run(Synthetic.java:42)'}:{})});
}
for(let i=0;i<200;i++){
 const sec=i*18,n=nodes[i%4];
 add(sec,n,'INFO','org.elasticsearch.cluster.service.ClusterApplierService','Synthetic cluster state applied');
 if(i>=30&&i<=45) add(sec+1,nodes[0],'WARN','org.elasticsearch.cluster.routing.allocation.DiskThresholdMonitor','High disk watermark exceeded on demo node');
 if(i>=65&&i<=79) add(sec+2,nodes[1],'ERROR','org.elasticsearch.action.bulk.TransportShardBulkAction','Synthetic bulk operation failed','org.elasticsearch.common.util.concurrent.EsRejectedExecutionException');
 if(i>=95&&i<=103) add(sec+3,nodes[0],'ERROR','org.elasticsearch.indices.cluster.IndicesClusterStateService','Synthetic shard recovery failed','org.elasticsearch.index.shard.IndexShardRecoveryException');
 if(i>=130&&i<=141) add(sec+4,nodes[3],'WARN','org.elasticsearch.monitor.jvm.JvmGcMonitorService','Synthetic GC overhead warning');
 if(i>=160&&i<=165) add(sec+5,nodes[3],'ERROR','org.elasticsearch.transport.TransportService','Synthetic node disconnected','org.elasticsearch.transport.NodeDisconnectedException');
 if(i===172)add(sec+7,nodes[2],'ERROR','org.elasticsearch.cluster.coordination.ClusterBootstrapService','Synthetic cluster coordination failure','org.elasticsearch.discovery.MasterNotDiscoveredException');
}
writeFileSync(process.argv[2]??'docs/examples/elasticsearch-dashboard-demo.ndjson',rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
console.log(rows.length+' synthetic records');