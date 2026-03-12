import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

export interface SocketUser {
  userId: string | number;
  username: string;
  role: string;
  socketId: string;
  connectedAt: Date;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string | number;
  senderName: string;
  senderRole: string;
  content: string;
  timestamp: Date;
  type: 'text' | 'file' | 'system';
  readBy: string[];
}

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000'],
    credentials: true,
  },
  namespace: 'chat',
})
export class WebSocketGatewayService
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WebSocketGatewayService.name);
  private connectedUsers: Map<string, SocketUser> = new Map();
  private userSocketMap: Map<string | number, string[]> = new Map(); // userId -> socketIds

  constructor(
    private configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  afterInit(server: Server) {
    this.logger.log('WebSocket Gateway initialized');

    // 设置心跳检测
    server.on('connection', (socket: Socket) => {
      socket.on('ping', (cb) => {
        if (typeof cb === 'function') {
          cb();
        }
      });
    });
  }

  async handleConnection(client: Socket) {
    try {
      const token =
        client.handshake.auth.token || client.handshake.headers.authorization;

      if (!token) {
        this.logger.warn(
          `Client ${client.id} attempted to connect without token`,
        );
        client.disconnect();
        return;
      }

      // 这里应该验证JWT token，获取用户信息
      // 为了简化，我们假设token验证通过
      const user = await this.authenticateUser(token);

      if (!user) {
        this.logger.warn(`Client ${client.id} failed authentication`);
        client.disconnect();
        return;
      }

      const socketUser: SocketUser = {
        userId: user.id,
        username: user.username,
        role: user.role,
        socketId: client.id,
        connectedAt: new Date(),
      };

      // 存储用户连接信息
      this.connectedUsers.set(client.id, socketUser);

      // 更新用户到socket的映射
      const userSockets = this.userSocketMap.get(user.id) || [];
      userSockets.push(client.id);
      this.userSocketMap.set(user.id, userSockets);

      // 加入用户专属房间
      client.join(`user:${user.id}`);

      // 根据角色加入不同的房间
      if (user.role !== 'customer') {
        client.join('agents');
      }
      client.join('all');

      this.logger.log(
        `User ${user.username} (${user.id}) connected with socket ${client.id}`,
      );

      // 通知用户连接成功
      client.emit('connected', {
        userId: user.id,
        username: user.username,
        role: user.role,
        socketId: client.id,
      });

      // 广播用户上线通知（给客服）
      if (user.role === 'customer') {
        this.server.to('agents').emit('customer_online', {
          userId: user.id,
          username: user.username,
          timestamp: new Date(),
        });
      }

      // 发送当前在线用户列表
      this.broadcastOnlineUsers();
    } catch (error) {
      this.logger.error(`Connection error for client ${client.id}:`, error);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    const user = this.connectedUsers.get(client.id);

    if (user) {
      this.logger.log(`User ${user.username} (${user.userId}) disconnected`);

      // 从连接用户中移除
      this.connectedUsers.delete(client.id);

      // 从用户socket映射中移除
      const userSockets = this.userSocketMap.get(user.userId) || [];
      const updatedSockets = userSockets.filter((id) => id !== client.id);

      if (updatedSockets.length === 0) {
        this.userSocketMap.delete(user.userId);

        // 广播用户下线通知（给客服）
        if (user.role === 'customer') {
          this.server.to('agents').emit('customer_offline', {
            userId: user.userId,
            username: user.username,
            timestamp: new Date(),
          });
        }
      } else {
        this.userSocketMap.set(user.userId, updatedSockets);
      }

      // 广播更新后的在线用户列表
      this.broadcastOnlineUsers();
    }
  }

  @SubscribeMessage('join_conversation')
  handleJoinConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string },
  ) {
    const user = this.connectedUsers.get(client.id);

    if (!user) {
      return { error: 'User not authenticated' };
    }

    const { conversationId } = data;
    client.join(`conversation:${conversationId}`);

    this.logger.log(
      `User ${user.username} joined conversation ${conversationId}`,
    );

    return { success: true, conversationId };
  }

  @SubscribeMessage('leave_conversation')
  handleLeaveConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string },
  ) {
    const user = this.connectedUsers.get(client.id);

    if (!user) {
      return { error: 'User not authenticated' };
    }

    const { conversationId } = data;
    client.leave(`conversation:${conversationId}`);

    this.logger.log(
      `User ${user.username} left conversation ${conversationId}`,
    );

    return { success: true, conversationId };
  }

  @SubscribeMessage('send_message')
  handleMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      conversationId: string;
      content: string;
      type?: 'text' | 'file' | 'system';
      metadata?: Record<string, any>;
    },
  ) {
    const user = this.connectedUsers.get(client.id);

    if (!user) {
      return { error: 'User not authenticated' };
    }

    const { conversationId, content, type = 'text', metadata = {} } = data;

    const message: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      conversationId,
      senderId: user.userId,
      senderName: user.username,
      senderRole: user.role,
      content,
      timestamp: new Date(),
      type,
      readBy: [user.userId.toString()],
    };

    // 广播消息到对话房间
    this.server.to(`conversation:${conversationId}`).emit('new_message', {
      ...message,
      metadata,
    });

    // 记录消息发送
    this.logger.log(
      `Message sent to conversation ${conversationId} by ${user.username}`,
    );

    return { success: true, messageId: message.id };
  }

  @SubscribeMessage('message')
  handleLegacyMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: Record<string, any>,
  ) {
    this.logger.log(`Legacy message broadcast from socket ${client.id}`);
    this.server.emit('message', data);
    return { success: true };
  }

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string; isTyping: boolean },
  ) {
    const user = this.connectedUsers.get(client.id);

    if (!user) {
      return { error: 'User not authenticated' };
    }

    const { conversationId, isTyping } = data;

    // 广播打字状态到对话房间（排除自己）
    client.to(`conversation:${conversationId}`).emit('user_typing', {
      userId: user.userId,
      username: user.username,
      conversationId,
      isTyping,
      timestamp: new Date(),
    });

    return { success: true };
  }

  @SubscribeMessage('read_receipt')
  handleReadReceipt(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string; messageId: string },
  ) {
    const user = this.connectedUsers.get(client.id);

    if (!user) {
      return { error: 'User not authenticated' };
    }

    const { conversationId, messageId } = data;

    // 广播已读回执到对话房间
    this.server.to(`conversation:${conversationId}`).emit('message_read', {
      userId: user.userId,
      username: user.username,
      conversationId,
      messageId,
      timestamp: new Date(),
    });

    return { success: true };
  }

  // 辅助方法：广播在线用户列表
  private broadcastOnlineUsers() {
    const onlineUsers = Array.from(this.connectedUsers.values()).map(
      (user) => ({
        userId: user.userId,
        username: user.username,
        role: user.role,
        connectedAt: user.connectedAt,
      }),
    );

    // 发送给所有客服
    this.server.to('agents').emit('online_users', {
      users: onlineUsers,
      timestamp: new Date(),
    });

    // 发送在线客服数量给客户
    const onlineAgents = onlineUsers.filter(
      (user) => user.role === 'agent' || user.role === 'admin',
    );
    this.server.to('all').emit('online_agents_count', {
      count: onlineAgents.length,
      timestamp: new Date(),
    });
  }

  // 辅助方法：验证用户（简化版）
  private async authenticateUser(token: string): Promise<any> {
    try {
      const normalizedToken = String(token || '')
        .replace(/^Bearer\s+/i, '')
        .trim();

      if (!normalizedToken) {
        return null;
      }

      const payload = await this.jwtService.verifyAsync(normalizedToken);
      const role = String(payload?.role || 'USER').trim() || 'USER';

      return {
        id: payload?.sub,
        username: payload?.username || `user_${String(payload?.sub || '')}`,
        role,
      };
    } catch (error) {
      this.logger.error('Authentication error:', error);
      return null;
    }
  }

  // 公共方法：发送消息到特定用户
  public sendToUser(userId: string | number, event: string, data: any) {
    const socketIds = this.userSocketMap.get(userId) || [];

    socketIds.forEach((socketId) => {
      this.server.to(socketId).emit(event, data);
    });
  }

  // 公共方法：发送消息到对话
  public sendToConversation(conversationId: string, event: string, data: any) {
    this.server.to(`conversation:${conversationId}`).emit(event, data);
  }

  // 公共方法：广播给所有客服
  public broadcastToAgents(event: string, data: any) {
    this.server.to('agents').emit(event, data);
  }

  // 公共方法：获取在线用户
  public getOnlineUsers(): SocketUser[] {
    return Array.from(this.connectedUsers.values());
  }

  // 公共方法：获取用户是否在线
  public isUserOnline(userId: string | number): boolean {
    return this.userSocketMap.has(userId);
  }
}
