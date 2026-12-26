import { Logger } from '@nestjs/common';
import { type OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service.js';
import type { RequestHistory } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FirebasePush } from './firebase-push.js';

@WebSocketGateway({ transports: ['websocket'] })
export class TrackingGateway implements OnGatewayInit {
  @WebSocketServer() server: Server;
  constructor(private readonly auth: AuthService, private readonly db: PrismaService, private readonly push: FirebasePush) {}

  private async identify(socket: Socket) {
    const token: unknown = socket.handshake.auth.token;
    if (typeof token !== 'string') return null;
    const payload = await this.auth.verify(token);
    if (payload?.typ !== 'guest') return null;
    return (await this.auth.resolveGuest(payload))?.id;
  }

  afterInit(server: Server) {
    server.use(async (socket, next) => {
      try {
        const { queue, token } = socket.handshake.auth;
        if (queue === 'KITCHEN' || queue === 'HOUSEKEEPING') {
          const payload = typeof token === 'string' ? await this.auth.verify(token) : null;
          const staff = payload?.typ === 'staff' ? await this.auth.resolveStaff(payload) : null;
          if (!staff || ![queue, 'MANAGER', 'RECEPTION'].includes(staff.department)) {
            return next(new Error('Unauthorized'));
          }
          await socket.join('queue:' + queue);
          return next();
        }
        const stayId = await this.identify(socket);
        if (!stayId) return next(new Error('Unauthorized'));
        await socket.join('stay:' + stayId);
        next();
      } catch {
        next(new Error('Unavailable'));
      }
    });
  }

  // Only signal invalidation. REST checks current access before returning any data.
  queueChanged(queue: 'KITCHEN' | 'HOUSEKEEPING') {
    this.server?.to('queue:' + queue).emit('queue.changed');
  }

  async publish(event: RequestHistory) {
    try {
      const row = await this.db.serviceRequest.findUnique({
        where: { id: event.requestId }, select: { type: true, stayId: true, stay: { select: { active: true } } },
      });
      if (row) this.queueChanged(row.type === 'FOOD' ? 'KITCHEN' : 'HOUSEKEEPING');
      if (!row?.stayId || !row.stay?.active) return;
      const stayId = row.stayId;
      const { id: eventId, status, requestId } = event;
      const ids = await this.server.in('stay:' + stayId).allSockets();
      for (const id of ids) {
        const socket = this.server.sockets.sockets.get(id);
        if (!socket) continue;
        if (await this.identify(socket) !== stayId) socket.disconnect(true);
        else socket.emit('request.updated', { requestId, status, eventId });
      }
      const devices = await this.db.pushDevice.findMany({
        where: { stayId, stay: { active: true }, expiresAt: { gt: new Date() } },
      });
      await Promise.all(devices.map(async ({ token, jti }) => {
        if (!await this.push.send(token, status)) await this.db.pushDevice.deleteMany({ where: { token, jti } });
      }));
    } catch {
      // The staff mutation has committed. REST history is authoritative on reconnect.
      Logger.warn('Could not deliver request update ' + event.id, 'TrackingGateway');
    }
  }
}
