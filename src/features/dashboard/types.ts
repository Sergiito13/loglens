import type { TableSession } from '../../core/logs/processing/tableSession';
import type { LogProcessingResult } from '../../core/logs/processing/types';

export interface DashboardProps {
  file: File;
  session: TableSession;
  result: LogProcessingResult;
  onNewFile: () => void;
}
