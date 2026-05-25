import { SuperAdminGuard } from './super-admin.guard';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';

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

  it('allows super_admin', () => {
    jest.spyOn(guard, 'canActivate' as any).mockReturnValueOnce(true);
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
});
