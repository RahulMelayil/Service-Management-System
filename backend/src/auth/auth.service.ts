import { randomInt } from 'node:crypto';
import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { ModuleAccessService } from '../access/module-access.service.js';
import type { User } from '../generated/prisma/client.js';
import { SmsProvider } from '../notifications/sms.provider.js';
import { ChangePasswordDto, LoginDto } from './dto/auth.dto.js';
import type { ResetPasswordDto } from './dto/reset.dto.js';
import { RegisterDto } from './dto/register.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly access: ModuleAccessService,
    private readonly sms: SmsProvider,
  ) {}

  async login(dto: LoginDto) {
    const username = dto.username.trim();
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ mobile: username }, { email: username.toLowerCase() }] },
    });
    const ok = user && user.isActive && (await bcrypt.compare(dto.password, user.passwordHash));
    if (!ok) throw new UnauthorizedException('Invalid username or password');
    return this.issueTokens(user);
  }

  /**
   * Self-service customer sign-up. The customer lands in the Customers master straight away. If staff had already
   * added a customer with this mobile number (and no login yet), the new login is attached to that record instead
   * of creating a second one.
   */
  async register(dto: RegisterDto) {
    const email = dto.email?.trim().toLowerCase() || null;
    const clash = await this.prisma.user.findFirst({
      where: { OR: [{ mobile: dto.mobile }, ...(email ? [{ email }] : [])] },
      select: { mobile: true },
    });
    if (clash) {
      throw new ConflictException(
        clash.mobile === dto.mobile
          ? 'An account with this mobile number already exists. Please sign in.'
          : 'An account with this email already exists. Please sign in.',
      );
    }

    const name = dto.name.trim();
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const existing = await this.prisma.customer.findFirst({ where: { mobile: dto.mobile }, select: { id: true, userId: true, email: true } });
    // the same company must not be registered twice; the record found by mobile number is the one being claimed, so it is exempt
    if (await this.nameTaken(name, existing?.id)) {
      throw new ConflictException(`A customer named "${name}" is already registered. Please sign in, or contact us if this is your company and you cannot get in.`);
    }
    if (existing?.userId) throw new ConflictException('An account with this mobile number already exists. Please sign in.');
    if (email) {
      const other = await this.prisma.customer.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, ...(existing ? { id: { not: existing.id } } : {}) }, select: { id: true } });
      if (other) throw new ConflictException('An account with this email already exists. Please sign in.');
    }
    const user = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.create({ data: { name, mobile: dto.mobile, email, role: 'CUSTOMER', passwordHash } });
      if (existing) {
        await tx.customer.update({ where: { id: existing.id }, data: { userId: u.id, email: existing.email ?? email } });
        return u;
      }
      await tx.customer.create({
        data: {
          name,
          mobile: dto.mobile,
          email,
          isCompany: dto.isCompany ?? false,
          gstin: dto.gstin?.trim().toUpperCase() || null,
          address: dto.address?.trim() || null,
          city: dto.city?.trim() || null,
          userId: u.id,
        },
      });
      return u;
    });
    return this.issueTokens(user);
  }

  /** Names are compared ignoring capitals, extra spaces and full stops, so "ABC  Traders." and "abc traders" count as one. */
  private normaliseName(n: string) {
    return n.toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  async nameTaken(name: string, exceptCustomerId?: string) {
    const target = this.normaliseName(name);
    if (target.length < 2) return false;
    const rows = await this.prisma.customer.findMany({
      where: { name: { contains: target.split(' ')[0], mode: 'insensitive' }, ...(exceptCustomerId ? { id: { not: exceptCustomerId } } : {}) },
      select: { name: true },
    });
    return rows.some((r) => this.normaliseName(r.name) === target);
  }

  /**
   * Password reset for customers: a 6-digit code goes to their mobile and is valid for 10 minutes.
   * At most 3 codes per number every 15 minutes. Staff passwords are reset by the admin instead.
   */
  async forgotPassword(mobile: string) {
    const generic = { ok: true, message: 'If this mobile number has an account, a 6-digit code has been sent to it.' };
    const user = await this.prisma.user.findFirst({ where: { mobile, role: 'CUSTOMER', isActive: true }, select: { id: true } });
    if (!user) return generic;
    const recent = await this.prisma.otpCode.count({ where: { mobile, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } } });
    if (recent >= 3) throw new HttpException('Too many codes requested. Please try again in a few minutes.', HttpStatus.TOO_MANY_REQUESTS);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.otpCode.create({ data: { mobile, codeHash: await bcrypt.hash(code, 8), expiresAt: new Date(Date.now() + 10 * 60_000) } });
    await this.sms.send(mobile, `${code} is your ServiceDesk password reset code. It is valid for 10 minutes. Do not share it with anyone.`);
    return generic;
  }

  async resetPassword(dto: ResetPasswordDto) {
    const bad = new BadRequestException('That code is wrong or has expired. Ask for a new one.');
    const otp = await this.prisma.otpCode.findFirst({
      where: { mobile: dto.mobile, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp || otp.attempts >= 5) throw bad;
    if (!(await bcrypt.compare(dto.code, otp.codeHash))) {
      await this.prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw bad;
    }
    const user = await this.prisma.user.findFirst({ where: { mobile: dto.mobile, role: 'CUSTOMER', isActive: true } });
    if (!user) throw bad;
    await this.prisma.$transaction([
      this.prisma.otpCode.updateMany({ where: { mobile: dto.mobile, consumedAt: null }, data: { consumedAt: new Date() } }),
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(dto.newPassword, 10) } }),
    ]);
    return { ok: true };
  }

  async refresh(refreshToken: string) {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; type: string }>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
      if (payload.type !== 'refresh') throw new Error();
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user || !user.isActive) throw new Error();
      return this.issueTokens(user);
    } catch {
      throw new UnauthorizedException('Session expired, please log in again');
    }
  }

  /** The signed-in person, with the modules their role has been given so the app can show the right menus. */
  async me(userId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, name: true, email: true, mobile: true, role: true, branchId: true, skills: true },
    });
    return { ...u, modules: await this.access.modulesFor(u.role) };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException('Current password is wrong');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, 10) },
    });
    return { ok: true };
  }

  async issueTokens(user: User) {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role, name: user.name, branchId: user.branchId, type: 'access' },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: Number(this.config.get('JWT_ACCESS_TTL_SECONDS') ?? 900),
      },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, type: 'refresh' },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: Number(this.config.get('JWT_REFRESH_TTL_SECONDS') ?? 604800),
      },
    );
    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id, name: user.name, role: user.role, email: user.email, mobile: user.mobile, branchId: user.branchId,
        modules: await this.access.modulesFor(user.role),
      },
    };
  }
}
