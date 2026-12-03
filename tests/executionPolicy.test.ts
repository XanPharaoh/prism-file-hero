import { describe, expect, it } from 'vitest';
import { resolveExecutionPolicy } from '../services/executionPolicy';

describe('execution policy', () => {
  it('allows one anonymous statement try as a local-only run', () => {
    expect(resolveExecutionPolicy({
      toolId: 'bank-statement-to-xlsx',
      signedIn: false,
      guestTaskCount: 0,
      internalDesktop: false,
    })).toEqual({
      allowed: true,
      requiresAuth: false,
      localOnly: true,
      skipServerAuthorization: true,
    });
  });

  it('still lets an anonymous run continue after the local-only first pass, without a sign-in', () => {
    expect(resolveExecutionPolicy({
      toolId: 'bank-statement-to-xlsx',
      signedIn: false,
      guestTaskCount: 1,
      internalDesktop: false,
    })).toEqual({
      allowed: true,
      requiresAuth: false,
      localOnly: false,
      skipServerAuthorization: true,
    });
  });

  it('keeps anonymous free local tools available without server authorization', () => {
    expect(resolveExecutionPolicy({
      toolId: 'merge',
      signedIn: false,
      guestTaskCount: 0,
      internalDesktop: false,
    })).toEqual({
      allowed: true,
      requiresAuth: false,
      localOnly: false,
      skipServerAuthorization: true,
    });
  });

  it('grants the local-only guest run to the statement tool and to nothing else', () => {
    expect(resolveExecutionPolicy({
      toolId: 'pdf-to-docx',
      signedIn: false,
      guestTaskCount: 0,
      internalDesktop: false,
    })).toMatchObject({ allowed: true, localOnly: false });
  });

  it('keeps signed-in statement runs on the normal server-authorized path', () => {
    expect(resolveExecutionPolicy({
      toolId: 'bank-statement-to-xlsx',
      signedIn: true,
      guestTaskCount: 0,
      internalDesktop: false,
    })).toEqual({
      allowed: true,
      requiresAuth: false,
      localOnly: false,
      skipServerAuthorization: false,
    });
  });

  it('preserves the internal desktop execution path', () => {
    expect(resolveExecutionPolicy({
      toolId: 'pdf-to-docx',
      signedIn: false,
      guestTaskCount: 1,
      internalDesktop: true,
    })).toEqual({
      allowed: true,
      requiresAuth: false,
      localOnly: false,
      skipServerAuthorization: true,
    });
  });
});
