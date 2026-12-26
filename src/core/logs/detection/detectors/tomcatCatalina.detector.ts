import {
  countTomcatCatalinaSampleMatches, TOMCAT_CATALINA_FORMAT, TOMCAT_CATALINA_NAME,
} from '../../parsers/tomcatCatalina.parser';
import type { LogDetector } from '../types';

export const tomcatCatalinaDetector: LogDetector = {
  id: TOMCAT_CATALINA_FORMAT,
  name: TOMCAT_CATALINA_NAME,
  matches: (line) => countTomcatCatalinaSampleMatches([line]) > 0,
  countSampleMatches: countTomcatCatalinaSampleMatches,
};
