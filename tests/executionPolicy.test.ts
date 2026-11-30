import { describe, expect, it } from 'vitest';
import { resolveExecutionPolicy } from '../services/executionPolicy';

describe('execution policy', () => {
  it('allows one anonymous statement try as a local-only run', () => {
    expect(resolveExecutionPolicy({
      toolId: 'pdf-to-excel',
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

  it('requires sign in after the anonymous statement try is used', () => {
    expect(resolveExecutionPolicy({
      toolId: 'pdf-to-excel',
      signedIn: false,
      guestTaskCount: 1,
      internalDesktop: false,
    })).toEqual({
      allowed: false,
      requiresAuth: true,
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

  it('does not grant the guest try to other AI tools', () => {
    expect(resolveExecutionPolicy({
      toolId: 'pdf-to-word',
      signedIn: false,
      guestTaskCount: 0,
      internalDesktop: false,
    })).toMatchObject({ allowed: false, requiresAuth: true });
  });

  it('keeps signed-in statement runs on the normal server-authorized path', () => {
    expect(resolveExecutionPolicy({
      toolId: 'pdf-to-excel',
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
      toolId: 'pdf-to-word',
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
