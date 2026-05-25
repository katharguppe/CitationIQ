import { SuperAdminGuard } from './super-admin.guard';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

function makeCtx(role: string | undefined) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { userId: 'u1', tenantId: 't1', role } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('SuperAdminGuard', () => {
  let guard: SuperAdminGuard;
  beforeEach(() => { guard = new SuperAdminGuard(); });

  it('allows super_admin role through checkRole', () => {
    expect(() => (guard as any).checkRole(makeCtx('super_admin'))).not.toThrow();
  });

  it('throws ForbiddenException for tenant_admin', () => {
    expect(() => (guard as any).checkRole(makeCtx('tenant_admin'))).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException for client_manager', () => {
    expect(() => (guard as any).checkRole(makeCtx('client_manager'))).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when no user', () => {
    expect(() => (guard as any).checkRole(makeCtx(undefined))).toThrow(ForbiddenException);
  });

  it('canActivate calls checkRole after parent validation', async () => {
    jest.spyOn(guard as any, 'checkRole');
    jest.spyOn(JwtAuthGuard.prototype, 'canActivate').mockResolvedValueOnce(true);
    const result = await guard.canActivate(makeCtx('super_admin'));
    expect(result).toBe(true);
    expect((guard as any).checkRole).toHaveBeenCalled();
  });

  it('rejects when parent JWT validation fails', async () => {
    jest.spyOn(JwtAuthGuard.prototype, 'canActivate').mockRejectedValueOnce(new Error('Invalid token'));
    await expect(guard.canActivate(makeCtx('super_admin'))).rejects.toThrow('Invalid token');
  });
});
