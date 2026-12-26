import { Injectable, Logger } from '@nestjs/common';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import type { RequestStatus } from '../generated/prisma/client.js';

const labels: Record<RequestStatus, string> = {
  PENDING: 'Yêu cầu đang chờ tiếp nhận.',
  IN_PROGRESS: 'Nhân viên đang xử lý yêu cầu.',
  COMPLETED: 'Yêu cầu đã hoàn thành.',
  CANCELLED: 'Yêu cầu đã được hủy.',
};

@Injectable()
export class FirebasePush {
  // false means permanently unregistered. Transient errors should not remove the binding.
  async send(token: string, status: RequestStatus): Promise<boolean> {
    if (process.env.FCM_ENABLED !== 'true') return true;
    try {
      const app = getApps()[0] ?? initializeApp();
      await getMessaging(app).send({
        token,
        notification: { title: 'HeartSteal Hotel', body: labels[status] },
        android: { priority: 'high', ttl: 60000, notification: { channelId: 'requests' } },
      });
      return true;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') return false;
      Logger.warn('FCM delivery failed', 'FirebasePush');
      return true;
    }
  }
}
