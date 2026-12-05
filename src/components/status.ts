import type { OppStatus } from '../state/store';

export function statusLabel(s: OppStatus | string) {
  switch (s) {
    case 'proposed': return 'Awaiting approval';
    case 'approved': return 'Approved';
    case 'rejected': return 'Rejected';
    case 'executed': return 'Executed in sandbox';
    case 'verified': return 'Verified by replay';
    case 'execution_failed': return 'Sandbox execution failed';
    default: return s;
  }
}

export function statusTone(s: OppStatus | string): 'amber' | 'rose' | 'emerald' | 'electric' | 'cyan' {
  switch (s) {
    case 'proposed': return 'amber';
    case 'rejected': return 'rose';
    case 'execution_failed': return 'rose';
    case 'approved': return 'electric';
    case 'executed': return 'cyan';
    default: return 'emerald';
  }
}
