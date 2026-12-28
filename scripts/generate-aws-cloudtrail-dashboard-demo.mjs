import { writeFileSync } from 'node:fs';
const slots=[
  ['ec2.amazonaws.com','DescribeInstances','Management',true,true],
  ['s3.amazonaws.com','GetObject','Data',true,false],
  ['iam.amazonaws.com','GetRole','Management',true,true],
  ['cloudwatch.amazonaws.com','GetMetricData','Management',true,true],
  ['s3.amazonaws.com','PutObject','Data',false,false],
  ['logs.amazonaws.com','DescribeLogGroups','Management',true,true],
  ['kms.amazonaws.com','Decrypt','Management',true,true],
  ['ec2.amazonaws.com','DescribeVolumes','Management',true,true],
];
const Records=[];
for(let i=0;i<240;i++){
  const [eventSource,eventName,eventCategory,readOnly,managementEvent]=slots[i%slots.length];
  const userIdentity=[{type:'AssumedRole',arn:'arn:aws:sts::000000000000:assumed-role/DemoRole/FictionalSession',principalId:'DEMO:SESSION'},{type:'IAMUser',arn:'arn:aws:iam::000000000000:user/DemoUser'},{type:'AWSService',invokedBy:'example.invalid'},{type:'FederatedUser',principalId:'DEMO:FEDERATED'}][i%4];
  const minute= i<40 ? i*2 : i<140 ? 120+Math.floor((i-40)/5) : 180+(i-140)*2;
  const event={eventVersion:'1.09',userIdentity,eventTime:new Date(Date.UTC(2026,11,27,8,minute)).toISOString().replace('.000Z','Z'),eventSource,eventName,awsRegion:['eu-west-1','eu-central-1','us-east-1'][i%3],eventID:'synthetic-event-'+String(i).padStart(4,'0'),eventType:'AwsApiCall',eventCategory,readOnly,managementEvent};
  if(i>=55&&i<74)event.errorCode=i%3===0?'AccessDeniedException':'AccessDenied';
  else if(i%37===0)event.errorCode='ThrottlingException';
  if(i%13===0){delete event.managementEvent;delete event.readOnly;}
  if(i%17===0){delete event.eventType;delete event.eventCategory;}
  Records.push(event);
}
Records.push({...Records[63]},{...Records[102]},false);
writeFileSync(new URL('../docs/examples/aws-cloudtrail-dashboard-demo.json',import.meta.url),JSON.stringify({Records},null,2)+'\n');
