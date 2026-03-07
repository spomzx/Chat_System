import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from '../user/user.entity';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private userRepository: Repository<User>,
    private jwtService: JwtService,
  ) {}

  private resolveRole(user: Partial<User> & { username?: string }): UserRole {
    if ((user.username || '').toLowerCase() === 'admin') {
      return UserRole.SUPER_ADMIN;
    }

    if (user.role && Object.values(UserRole).includes(user.role)) {
      return user.role;
    }

    if (user.isAdmin) {
      return UserRole.ADMIN;
    }

    return UserRole.USER;
  }

  private buildAuthUser(user: Partial<User> & { id: number; username: string }): {
    id: number;
    username: string;
    role: UserRole;
    isAdmin: boolean;
    isSuperAdmin: boolean;
  } {
    const role = this.resolveRole(user);
    const isSuperAdmin = role === UserRole.SUPER_ADMIN;
    const isAdmin = role === UserRole.SUPER_ADMIN || role === UserRole.ADMIN;

    return {
      id: user.id,
      username: user.username,
      role,
      isAdmin,
      isSuperAdmin,
    };
  }

  private async normalizeAndPersistRole(user: User): Promise<User> {
    const normalizedRole = this.resolveRole(user);
    const normalizedIsAdmin = normalizedRole !== UserRole.USER;

    if (user.role !== normalizedRole || user.isAdmin !== normalizedIsAdmin) {
      user.role = normalizedRole;
      user.isAdmin = normalizedIsAdmin;
      return this.userRepository.save(user);
    }

    return user;
  }

  async validateUser(username: string, pass: string): Promise<any> {
    // 用户验证
    const user = await this.userRepository.findOne({ where: { username } });
    if (!user) {
      return null;
    }
    const isMatch = await bcrypt.compare(pass, user.password);
    if (user && isMatch) {
      const normalizedUser = await this.normalizeAndPersistRole(user);
      const { password, ...result } = normalizedUser;
      return result;
    }
    return null;
  }

  async login(user: any) {
    const authUser = this.buildAuthUser(user);
    const payload = {
      username: authUser.username,
      sub: authUser.id,
      role: authUser.role,
      isAdmin: authUser.isAdmin,
      isSuperAdmin: authUser.isSuperAdmin,
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: authUser,
    };
  }

  async register(username: string, password: string) {
    const existingUser = await this.userRepository.findOne({ where: { username } });
    if (existingUser) {
      throw new UnauthorizedException('Username already exists');
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = this.userRepository.create({
      username,
      password: hashedPassword,
      role: UserRole.USER,
      isAdmin: false,
    });
    await this.userRepository.save(newUser);
    const { password: _, ...result } = newUser;
    return result;
  }

  async changeUsername(userId: number, newUsername: string) {
    const normalizedUsername = (newUsername || '').trim();
    if (!normalizedUsername) {
      throw new BadRequestException('新用户名不能为空');
    }

    const existingUser = await this.userRepository.findOne({ where: { username: normalizedUsername } });
    if (existingUser && existingUser.id !== userId) {
      throw new ConflictException('用户名已存在');
    }

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }

    user.username = normalizedUsername;
    const updated = await this.userRepository.save(user);
    const { password, ...result } = updated;
    return result;
  }

  async changePassword(userId: number, currentPassword: string, newPassword: string) {
    const current = (currentPassword || '').trim();
    const next = (newPassword || '').trim();

    if (!current || !next) {
      throw new BadRequestException('当前密码和新密码不能为空');
    }
    if (next.length < 4) {
      throw new BadRequestException('新密码至少4位');
    }

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }

    const isCurrentPasswordValid = await bcrypt.compare(current, user.password);
    if (!isCurrentPasswordValid) {
      throw new UnauthorizedException('当前密码不正确');
    }

    user.password = await bcrypt.hash(next, 10);
    await this.userRepository.save(user);
    return { ok: true };
  }

  async getProfile(userId: number) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }

    const normalizedUser = await this.normalizeAndPersistRole(user);
    return this.buildAuthUser(normalizedUser);
  }

  async listUsers(actorUserId: number) {
    const actor = await this.userRepository.findOne({ where: { id: actorUserId } });
    if (!actor) {
      throw new UnauthorizedException('用户不存在');
    }

    const actorRole = this.resolveRole(actor);
    if (actorRole !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Super admin access required');
    }

    const users = await this.userRepository.find({
      select: ['id', 'username', 'isAdmin', 'role', 'createdAt', 'updatedAt'],
      order: { id: 'ASC' },
    });

    return users.map((item) => ({
      id: item.id,
      username: item.username,
      role: this.resolveRole(item),
      isAdmin: this.resolveRole(item) !== UserRole.USER,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }));
  }

  async grantAdminRole(actorUserId: number, targetUserId: number) {
    const actor = await this.userRepository.findOne({ where: { id: actorUserId } });
    if (!actor) {
      throw new UnauthorizedException('用户不存在');
    }

    if (this.resolveRole(actor) !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Super admin access required');
    }

    const target = await this.userRepository.findOne({ where: { id: targetUserId } });
    if (!target) {
      throw new UnauthorizedException('目标用户不存在');
    }

    target.role = this.resolveRole(target) === UserRole.SUPER_ADMIN ? UserRole.SUPER_ADMIN : UserRole.ADMIN;
    target.isAdmin = true;
    const updated = await this.userRepository.save(target);
    return this.buildAuthUser(updated);
  }

  async revokeAdminRole(actorUserId: number, targetUserId: number) {
    const actor = await this.userRepository.findOne({ where: { id: actorUserId } });
    if (!actor) {
      throw new UnauthorizedException('用户不存在');
    }

    if (this.resolveRole(actor) !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Super admin access required');
    }

    const target = await this.userRepository.findOne({ where: { id: targetUserId } });
    if (!target) {
      throw new UnauthorizedException('目标用户不存在');
    }

    if (this.resolveRole(target) === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('不能撤销超级管理员');
    }

    target.role = UserRole.USER;
    target.isAdmin = false;
    const updated = await this.userRepository.save(target);
    return this.buildAuthUser(updated);
  }

  async updateUserBySuperAdmin(
    actorUserId: number,
    input: { userId: number; newUsername?: string; role?: UserRole },
  ) {
    const actor = await this.userRepository.findOne({ where: { id: actorUserId } });
    if (!actor) {
      throw new UnauthorizedException('用户不存在');
    }

    if (this.resolveRole(actor) !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Super admin access required');
    }

    const target = await this.userRepository.findOne({ where: { id: Number(input?.userId || 0) } });
    if (!target) {
      throw new UnauthorizedException('目标用户不存在');
    }

    const nextUsername = String(input?.newUsername || '').trim();
    if (nextUsername) {
      const existing = await this.userRepository.findOne({ where: { username: nextUsername } });
      if (existing && existing.id !== target.id) {
        throw new ConflictException('用户名已存在');
      }
      target.username = nextUsername;
    }

    if (input?.role && Object.values(UserRole).includes(input.role)) {
      if (this.resolveRole(target) === UserRole.SUPER_ADMIN && input.role !== UserRole.SUPER_ADMIN) {
        throw new ForbiddenException('不能降级超级管理员');
      }
      target.role = input.role;
      target.isAdmin = input.role !== UserRole.USER;
    }

    const updated = await this.normalizeAndPersistRole(target);
    return this.buildAuthUser(updated);
  }
}
