import type { DeadlineAlert } from '../types/domain';
import { isActionableDeadline } from './deadline';

export type DeadlineFilter = 'ALL' | 'overdue' | 'week' | 'urgent';

export interface TaskFilters {
  picId: string;
  priority: string;
  category: string;
  phase: string;
  deadline: DeadlineFilter;
}

export const EMPTY_TASK_FILTERS: TaskFilters = {
  picId: 'ALL',
  priority: 'ALL',
  category: 'ALL',
  phase: 'ALL',
  deadline: 'ALL',
};

export function matchesTaskFilters(
  task: { picId: string; priority: string; category: string; phase: string },
  alert: DeadlineAlert,
  filters: TaskFilters,
): boolean {
  if (filters.picId !== 'ALL' && task.picId !== filters.picId) return false;
  if (filters.priority !== 'ALL' && task.priority !== filters.priority) return false;
  if (filters.category !== 'ALL' && task.category !== filters.category) return false;
  if (filters.phase !== 'ALL' && task.phase !== filters.phase) return false;
  if (filters.deadline === 'overdue') return alert.level === 'overdue';
  if (filters.deadline === 'week') return isActionableDeadline(alert) && alert.level !== 'overdue';
  if (filters.deadline === 'urgent') return isActionableDeadline(alert);
  return true;
}
