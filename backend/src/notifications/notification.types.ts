export type NotificationEvent =
  | { type: 'TICKET_CREATED'; ticketId: string }
  | { type: 'TICKET_ASSIGNED'; ticketId: string }
  | { type: 'TICKET_CLOSED'; ticketId: string }
  | { type: 'TADA_SUBMITTED'; claimId: string }
  | { type: 'TADA_DECIDED'; claimId: string };

export const NOTIFICATION_QUEUE = 'notifications';
