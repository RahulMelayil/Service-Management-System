import type { ClaimStatus } from '../api/types';

export const CLAIM_COLOR: Record<ClaimStatus, 'default' | 'info' | 'success' | 'error' | 'primary'> = {
  DRAFT: 'default',
  SUBMITTED: 'info',
  APPROVED: 'primary',
  REJECTED: 'error',
  PAID: 'success',
};
