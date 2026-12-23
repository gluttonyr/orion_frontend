import { apiRequest } from './api';

export type OrionNotification = {
  id: number;
  type: string;
  title: string;
  message: string;
  referenceId: number | null;
  createdAt: string;
  readAt: string | null;
};

/** `unreadByType` alimente les chiffres du menu ; absent sur un serveur pas encore à jour. */
export type NotificationList = { items: OrionNotification[]; unreadCount: number; unreadByType?: Record<string, number> };

export function getNotifications(token: string) {
  return apiRequest<NotificationList>('/notifications', { headers: { Authorization: `Bearer ${token}` } });
}

export function markNotificationRead(id: number, token: string) {
  return apiRequest<NotificationList>(`/notifications/${id}/read`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } });
}

/** Sans `types` : tout. Avec `types` : seulement ceux de la page du menu que l'on vient d'ouvrir. */
export function markAllNotificationsRead(token: string, types?: string[]) {
  return apiRequest<NotificationList>('/notifications/read-all', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    ...(types ? { body: JSON.stringify({ types }) } : {}),
  });
}
