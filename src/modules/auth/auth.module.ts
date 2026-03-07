import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LocalStrategy } from './local.strategy';
import { JwtStrategy } from './jwt.strategy';
import { AuthController } from './auth.controller';
import { UserModule } from '../user/user.module';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import type { StringValue } from 'ms';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error('JWT_SECRET is required');
}

function resolveJwtExpiresIn(): StringValue | undefined {
  const raw = String(process.env.JWT_EXPIRES_IN || '').trim().toLowerCase();
  if (!raw) return undefined;
  if (['0', 'none', 'never', 'false', 'off'].includes(raw)) return undefined;
  return raw as StringValue;
}

const jwtExpiresIn = resolveJwtExpiresIn();

@Module({
  imports: [
    UserModule,
    PassportModule,
    JwtModule.register({
      secret: jwtSecret,
      signOptions: jwtExpiresIn ? { expiresIn: jwtExpiresIn } : {},
    }),
  ],
  providers: [AuthService, LocalStrategy, JwtStrategy],
  controllers: [AuthController],
  exports: [AuthService],
})
export class AuthModule {} 
