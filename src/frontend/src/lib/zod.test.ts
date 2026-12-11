import { expect, it, vi } from 'vitest';

it('never builds code from text, which the content security policy forbids', async () => {
  const build = vi.fn();
  vi.stubGlobal(
    'Function',
    new Proxy(Function, {
      construct: (target, parameters: string[]) => {
        build();
        return Reflect.construct(target, parameters) as object;
      },
    }),
  );
  vi.resetModules();

  const { z } = await import('./zod');
  const result = z.object({ name: z.string() }).parse({ name: 'x' });

  expect(result).toEqual({ name: 'x' });
  expect(build).not.toHaveBeenCalled();
});
