import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service';
import type { Response } from 'express';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { Request as ExpressRequest } from 'express';
import { User } from '../user/user.entity';

interface AuthenticatedRequest extends ExpressRequest {
  user?: User & { userId?: number; isSuperAdmin?: boolean };
}

@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private authService: AuthService) {}

  private resolveCookieMaxAge(): number | undefined {
    const raw = String(process.env.JWT_COOKIE_MAX_AGE || '')
      .trim()
      .toLowerCase();
    if (!raw) return 30 * 24 * 60 * 60 * 1000;
    if (['0', 'none', 'never', 'session', 'false', 'off'].includes(raw))
      return undefined;

    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return 30 * 24 * 60 * 60 * 1000;
    return n;
  }

  private assertSuperAdmin(req: AuthenticatedRequest): void {
    const isSuperAdmin = Boolean(req?.user?.isSuperAdmin);
    if (!isSuperAdmin) {
      throw new ForbiddenException('Super admin access required');
    }
  }

  @Post('login')
  @UseGuards(AuthGuard('local'))
  async login(@Request() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response) {
    const loginResult = await this.authService.login(req.user);
    const maxAge = this.resolveCookieMaxAge();
    res.cookie('access_token', loginResult.access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge,
      path: '/',
    });
    return { user: loginResult.user, access_token: loginResult.access_token };
  }

  @Post('logout')
  async logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('access_token', { path: '/' });
    return { ok: true };
  }

  @Post('register')
  async register(@Body() body: { username: string; password: string }) {
    return this.authService.register(body.username, body.password);
  }

  @Post('change-username')
  @UseGuards(JwtAuthGuard)
  async changeUsername(
    @Request() req: AuthenticatedRequest,
    @Body() body: { newUsername: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const userId = Number(req?.user?.userId || 0);
    if (!userId) {
      throw new BadRequestException('无效用户');
    }

    const updatedUser = await this.authService.changeUsername(
      userId,
      body?.newUsername || '',
    );
    const loginResult = await this.authService.login(updatedUser);
    const maxAge = this.resolveCookieMaxAge();
    res.cookie('access_token', loginResult.access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge,
      path: '/',
    });

    return { user: loginResult.user };
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @Request() req: AuthenticatedRequest,
    @Body()
    body: {
      currentPassword: string;
      newPassword: string;
      confirmPassword?: string;
    },
  ) {
    const userId = Number(req?.user?.userId || 0);
    if (!userId) {
      throw new BadRequestException('无效用户');
    }

    if ((body?.newPassword || '') !== (body?.confirmPassword || '')) {
      throw new BadRequestException('两次输入的新密码不一致');
    }

    return this.authService.changePassword(
      userId,
      body?.currentPassword || '',
      body?.newPassword || '',
    );
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@Request() req: AuthenticatedRequest) {
    const userId = Number(req?.user?.userId || 0);
    if (!userId) {
      throw new BadRequestException('无效用户');
    }

    return this.authService.getProfile(userId);
  }

  @Get('users')
  @UseGuards(JwtAuthGuard)
  async listUsers(@Request() req: AuthenticatedRequest) {
    const actorUserId = Number(req?.user?.userId || 0);
    if (!actorUserId) {
      throw new BadRequestException('无效用户');
    }

    return this.authService.listUsers(actorUserId);
  }

  @Post('admin/grant')
  @UseGuards(JwtAuthGuard)
  async grantAdmin(@Request() req: AuthenticatedRequest, @Body() body: { userId: number }) {
    this.assertSuperAdmin(req);
    const actorUserId = Number(req?.user?.userId || 0);
    if (!actorUserId) {
      throw new BadRequestException('无效用户');
    }

    const userId = Number(body?.userId || 0);
    if (!userId) {
      throw new BadRequestException('userId 无效');
    }

    return this.authService.grantAdminRole(actorUserId, userId);
  }

  @Post('admin/revoke')
  @UseGuards(JwtAuthGuard)
  async revokeAdmin(@Request() req: AuthenticatedRequest, @Body() body: { userId: number }) {
    this.assertSuperAdmin(req);
    const actorUserId = Number(req?.user?.userId || 0);
    if (!actorUserId) {
      throw new BadRequestException('无效用户');
    }

    const userId = Number(body?.userId || 0);
    if (!userId) {
      throw new BadRequestException('userId 无效');
    }

    return this.authService.revokeAdminRole(actorUserId, userId);
  }

  @Post('users/update')
  @UseGuards(JwtAuthGuard)
  async updateUser(
    @Request() req: AuthenticatedRequest,
    @Body()
    body: {
      userId: number;
      newUsername?: string;
      role?: 'SUPER_ADMIN' | 'ADMIN' | 'USER';
    },
  ) {
    this.assertSuperAdmin(req);
    const actorUserId = Number(req?.user?.userId || 0);
    if (!actorUserId) {
      throw new BadRequestException('无效用户');
    }

    const userId = Number(body?.userId || 0);
    if (!userId) {
      throw new BadRequestException('userId 无效');
    }

    return this.authService.updateUserBySuperAdmin(actorUserId, {
      userId,
      newUsername: body?.newUsername,
      role: body?.role as any,
    });
  }
}
