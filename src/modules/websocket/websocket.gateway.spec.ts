import { Test, TestingModule } from '@nestjs/testing';
import { WebSocketGatewayService, SocketUser } from './websocket.gateway';
import { ConfigService } from '@nestjs/config';
import { Server } from 'socket.io';

// 创建更完整的mock socket对象
const createMockSocket = (overrides = {}) => {
  const mockSocket: any = {
    id: 'test-socket-id',
    handshake: {
      auth: {},
      headers: {},
      query: {},
      address: () => '127.0.0.1',
      time: new Date().toISOString(),
      xdomain: false,
      secure: false,
      issued: 0,
      url: '',
      method: '',
    },
    join: jest.fn(),
    emit: jest.fn(),
    disconnect: jest.fn(),
    on: jest.fn(),
    to: jest.fn().mockReturnThis(),
    leave: jest.fn(),
    rooms: new Set(),
    connected: true,
    disconnected: false,
    nsp: {
      name: '/chat',
      server: {} as any,
      sockets: new Map(),
    },
    client: {
      conn: {
        remoteAddress: '127.0.0.1',
      },
    },
    ...overrides,
  };
  return mockSocket;
};

describe('WebSocketGatewayService', () => {
  let gateway: WebSocketGatewayService;
  let configService: ConfigService;
  let mockServer: Partial<Server>;
  let mockSocket: any;

  beforeEach(async () => {
    mockServer = {
      on: jest.fn(),
      to: jest.fn().mockReturnThis(),
      emit: jest.fn(),
      sockets: {
        adapter: {
          rooms: new Map(),
        },
      } as any,
    };

    mockSocket = createMockSocket();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebSocketGatewayService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
      ],
    }).compile();

    gateway = module.get<WebSocketGatewayService>(WebSocketGatewayService);
    configService = module.get<ConfigService>(ConfigService);

    // 设置server实例
    gateway.server = mockServer as Server;
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  describe('afterInit', () => {
    it('should initialize WebSocket gateway', () => {
      const loggerSpy = jest.spyOn(gateway['logger'], 'log');

      gateway.afterInit(mockServer as Server);

      expect(loggerSpy).toHaveBeenCalledWith('WebSocket Gateway initialized');
      expect(mockServer.on).toHaveBeenCalledWith(
        'connection',
        expect.any(Function),
      );
    });
  });

  describe('handleConnection', () => {
    it('should disconnect client without token', async () => {
      const loggerSpy = jest.spyOn(gateway['logger'], 'warn');

      await gateway.handleConnection(mockSocket);

      expect(loggerSpy).toHaveBeenCalledWith(
        `Client ${mockSocket.id} attempted to connect without token`,
      );
      expect(mockSocket.disconnect).toHaveBeenCalled();
    });

    it('should disconnect client with invalid token', async () => {
      const mockSocketWithToken = createMockSocket({
        handshake: {
          ...mockSocket.handshake,
          auth: { token: 'invalid-token' },
        },
      });

      // 模拟authenticateUser返回null
      jest.spyOn(gateway as any, 'authenticateUser').mockResolvedValue(null);
      const loggerSpy = jest.spyOn(gateway['logger'], 'warn');

      await gateway.handleConnection(mockSocketWithToken);

      expect(loggerSpy).toHaveBeenCalledWith(
        `Client ${mockSocketWithToken.id} failed authentication`,
      );
      expect(mockSocketWithToken.disconnect).toHaveBeenCalled();
    });

    it('should connect client with valid token', async () => {
      const mockUser = {
        id: 'user-123',
        username: 'testuser',
        role: 'customer',
      };

      const mockSocketWithToken = createMockSocket({
        handshake: {
          ...mockSocket.handshake,
          auth: { token: 'valid-token' },
        },
        join: jest.fn(),
        emit: jest.fn(),
      });

      // 模拟authenticateUser返回用户
      jest
        .spyOn(gateway as any, 'authenticateUser')
        .mockResolvedValue(mockUser);
      const loggerSpy = jest.spyOn(gateway['logger'], 'log');
      const broadcastSpy = jest.spyOn(gateway as any, 'broadcastOnlineUsers');

      await gateway.handleConnection(mockSocketWithToken);

      expect(loggerSpy).toHaveBeenCalledWith(
        `User ${mockUser.username} (${mockUser.id}) connected with socket ${mockSocketWithToken.id}`,
      );
      expect(mockSocketWithToken.join).toHaveBeenCalledWith(
        `user:${mockUser.id}`,
      );
      expect(mockSocketWithToken.join).toHaveBeenCalledWith('all');
      expect(mockSocketWithToken.emit).toHaveBeenCalledWith('connected', {
        userId: mockUser.id,
        username: mockUser.username,
        role: mockUser.role,
        socketId: mockSocketWithToken.id,
      });
      expect(broadcastSpy).toHaveBeenCalled();

      // 验证用户被存储
      expect(gateway['connectedUsers'].get(mockSocketWithToken.id)).toEqual({
        userId: mockUser.id,
        username: mockUser.username,
        role: mockUser.role,
        socketId: mockSocketWithToken.id,
        connectedAt: expect.any(Date),
      });
    });

    it('should join agents room for agent role', async () => {
      const mockUser = {
        id: 'agent-123',
        username: 'testagent',
        role: 'agent',
      };

      const mockSocketWithToken = createMockSocket({
        handshake: {
          ...mockSocket.handshake,
          auth: { token: 'valid-token' },
        },
        join: jest.fn(),
        emit: jest.fn(),
      });

      jest
        .spyOn(gateway as any, 'authenticateUser')
        .mockResolvedValue(mockUser);

      await gateway.handleConnection(mockSocketWithToken);

      expect(mockSocketWithToken.join).toHaveBeenCalledWith(
        `user:${mockUser.id}`,
      );
      expect(mockSocketWithToken.join).toHaveBeenCalledWith('agents');
      expect(mockSocketWithToken.join).toHaveBeenCalledWith('all');
    });
  });

  describe('handleDisconnect', () => {
    it('should handle user disconnect', () => {
      const mockUser: SocketUser = {
        userId: 'user-123',
        username: 'testuser',
        role: 'customer',
        socketId: 'test-socket-id',
        connectedAt: new Date(),
      };

      // 先添加用户到连接列表
      gateway['connectedUsers'].set(mockSocket.id, mockUser);
      gateway['userSocketMap'].set(mockUser.userId, [mockSocket.id]);

      const loggerSpy = jest.spyOn(gateway['logger'], 'log');
      const broadcastSpy = jest.spyOn(gateway as any, 'broadcastOnlineUsers');

      gateway.handleDisconnect(mockSocket);

      expect(loggerSpy).toHaveBeenCalledWith(
        `User ${mockUser.username} (${mockUser.userId}) disconnected`,
      );
      expect(gateway['connectedUsers'].has(mockSocket.id)).toBe(false);
      expect(gateway['userSocketMap'].has(mockUser.userId)).toBe(false);
      expect(broadcastSpy).toHaveBeenCalled();

      // 验证customer_offline事件被触发
      expect(mockServer.to).toHaveBeenCalledWith('agents');
      expect(mockServer.emit).toHaveBeenCalledWith('customer_offline', {
        userId: mockUser.userId,
        username: mockUser.username,
        timestamp: expect.any(Date),
      });
    });

    it('should handle disconnect for user with multiple sockets', () => {
      const mockUser: SocketUser = {
        userId: 'user-123',
        username: 'testuser',
        role: 'customer',
        socketId: 'test-socket-id',
        connectedAt: new Date(),
      };

      const anotherSocketId = 'another-socket-id';

      // 添加用户到连接列表，有多个socket
      gateway['connectedUsers'].set(mockSocket.id, mockUser);
      gateway['connectedUsers'].set(anotherSocketId, {
        ...mockUser,
        socketId: anotherSocketId,
      });
      gateway['userSocketMap'].set(mockUser.userId, [
        mockSocket.id,
        anotherSocketId,
      ]);

      const broadcastSpy = jest.spyOn(gateway as any, 'broadcastOnlineUsers');

      gateway.handleDisconnect(mockSocket);

      // 用户应该仍然在userSocketMap中（因为还有另一个socket）
      expect(gateway['userSocketMap'].get(mockUser.userId)).toEqual([
        anotherSocketId,
      ]);
      expect(broadcastSpy).toHaveBeenCalled();

      // customer_offline事件不应该被触发（因为用户仍然在线）
      expect(mockServer.emit).not.toHaveBeenCalledWith(
        'customer_offline',
        expect.anything(),
      );
    });
  });

  describe('handleJoinConversation', () => {
    it('should allow authenticated user to join conversation', () => {
      const mockUser: SocketUser = {
        userId: 'user-123',
        username: 'testuser',
        role: 'customer',
        socketId: 'test-socket-id',
        connectedAt: new Date(),
      };

      const mockSocketWithUser = createMockSocket({
        join: jest.fn(),
      });

      gateway['connectedUsers'].set(mockSocket.id, mockUser);

      const result = gateway.handleJoinConversation(mockSocketWithUser, {
        conversationId: 'conv-123',
      });

      expect(mockSocketWithUser.join).toHaveBeenCalledWith(
        'conversation:conv-123',
      );
      expect(result).toEqual({ success: true, conversationId: 'conv-123' });
    });

    it('should return error for unauthenticated user', () => {
      const result = gateway.handleJoinConversation(mockSocket, {
        conversationId: 'conv-123',
      });

      expect(result).toEqual({ error: 'User not authenticated' });
    });
  });

  describe('handleLeaveConversation', () => {
    it('should allow authenticated user to leave conversation', () => {
      const mockUser: SocketUser = {
        userId: 'user-123',
        username: 'testuser',
        role: 'customer',
        socketId: 'test-socket-id',
        connectedAt: new Date(),
      };

      const mockSocketWithUser = createMockSocket({
        leave: jest.fn(),
      });

      gateway['connectedUsers'].set(mockSocket.id, mockUser);

      const result = gateway.handleLeaveConversation(mockSocketWithUser, {
        conversationId: 'conv-123',
      });

      expect(mockSocketWithUser.leave).toHaveBeenCalledWith(
        'conversation:conv-123',
      );
      expect(result).toEqual({ success: true, conversationId: 'conv-123' });
    });

    it('should return error for unauthenticated user', () => {
      const result = gateway.handleLeaveConversation(mockSocket, {
        conversationId: 'conv-123',
      });

      expect(result).toEqual({ error: 'User not authenticated' });
    });
  });

  describe('sendToUser', () => {
    it('should send message to user', () => {
      const userId = 'user-123';
      const event = 'test_event';
      const data = { message: 'Hello' };

      gateway['userSocketMap'].set(userId, ['socket-1', 'socket-2']);

      gateway.sendToUser(userId, event, data);

      expect(mockServer.to).toHaveBeenCalledWith('socket-1');
      expect(mockServer.to).toHaveBeenCalledWith('socket-2');
      expect(mockServer.emit).toHaveBeenCalledWith(event, data);
    });

    it('should not send message to offline user', () => {
      const userId = 'non-existent-user';
      const event = 'test_event';
      const data = { message: 'Hello' };

      gateway.sendToUser(userId, event, data);

      expect(mockServer.to).not.toHaveBeenCalled();
      expect(mockServer.emit).not.toHaveBeenCalled();
    });
  });

  describe('sendToConversation', () => {
    it('should send message to conversation room', () => {
      const conversationId = 'conv-123';
      const event = 'new_message';
      const data = { message: 'Hello world' };

      gateway.sendToConversation(conversationId, event, data);

      expect(mockServer.to).toHaveBeenCalledWith(
        `conversation:${conversationId}`,
      );
      expect(mockServer.emit).toHaveBeenCalledWith(event, data);
    });
  });

  describe('broadcastToAgents', () => {
    it('should broadcast message to agents room', () => {
      const eventName = 'customer_waiting';
      const data = { customerId: 'cust-123', waitTime: 120 };

      gateway.broadcastToAgents(eventName, data);

      expect(mockServer.to).toHaveBeenCalledWith('agents');
      expect(mockServer.emit).toHaveBeenCalledWith(eventName, data);
    });
  });

  describe('getOnlineUsers', () => {
    it('should return list of online users', () => {
      const mockUser1: SocketUser = {
        userId: 'user-123',
        username: 'user1',
        role: 'customer',
        socketId: 'socket-1',
        connectedAt: new Date(),
      };

      const mockUser2: SocketUser = {
        userId: 'user-456',
        username: 'user2',
        role: 'agent',
        socketId: 'socket-2',
        connectedAt: new Date(),
      };

      gateway['connectedUsers'].set('socket-1', mockUser1);
      gateway['connectedUsers'].set('socket-2', mockUser2);

      const onlineUsers = gateway.getOnlineUsers();

      expect(onlineUsers).toHaveLength(2);
      expect(onlineUsers).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            userId: 'user-123',
            username: 'user1',
            role: 'customer',
          }),
          expect.objectContaining({
            userId: 'user-456',
            username: 'user2',
            role: 'agent',
          }),
        ]),
      );
    });
  });

  describe('isUserOnline', () => {
    it('should return true for online user', () => {
      const userId = 'user-123';
      gateway['userSocketMap'].set(userId, ['socket-1', 'socket-2']);

      expect(gateway.isUserOnline(userId)).toBe(true);
    });

    it('should return false for offline user', () => {
      expect(gateway.isUserOnline('non-existent-user')).toBe(false);
    });
  });
});
