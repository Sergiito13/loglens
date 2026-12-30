import {VPC_FORMAT,VPC_NAME,isVpcHeader,parseVpcFlow} from '../../parsers/awsVpcFlow.parser';
import type {LogDetector} from '../types';
export const awsVpcFlowDetector:LogDetector={id:VPC_FORMAT,name:VPC_NAME,matches:line=>isVpcHeader(line)||parseVpcFlow(line,1)!==null};
