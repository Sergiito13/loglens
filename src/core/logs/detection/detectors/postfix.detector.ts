import { POSTFIX_FORMAT, POSTFIX_NAME, isPostfixCandidate } from '../../parsers/postfix.parser';
import type { LogDetector } from '../types';
export const postfixDetector:LogDetector={id:POSTFIX_FORMAT,name:POSTFIX_NAME,matches:isPostfixCandidate};
