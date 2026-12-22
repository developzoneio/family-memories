import { expect, type Locator, type Page } from '@playwright/test';

import { FakeApi } from '../src/test/fake-api';

/** Puts a simulated API in front of the page. What it does not answer would reach a closed port. */
export async function simulateApi(page: Page): Promise<FakeApi> {
  const api = new FakeApi();

  // Not `**/api/**`, which would also match the source files in `src/api`
  const isApi = (url: URL) => url.pathname.startsWith('/api/');
  await page.route(isApi, async (route) => {
    const request = route.request();
    const answer = await api.answer({
      method: request.method(),
      path: new URL(request.url()).pathname,
      query: new URL(request.url()).search,
      headers: request.headers(),
      body: request.postData(),
    });

    if (answer === 'no connection') {
      await route.abort('connectionfailed');
    } else if (typeof answer.body === 'string') {
      await route.fulfill({
        status: answer.status,
        contentType: 'text/html',
        body: answer.body,
      });
    } else {
      await route.fulfill({
        status: answer.status,
        contentType: 'application/json',
        body: answer.body === undefined ? '' : JSON.stringify(answer.body),
      });
    }
  });

  return api;
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Every control is at least 44 px high (VIS-11) and lies inside the screen. */
export async function expectUsableControls(page: Page, area: Locator) {
  await expect(area).toBeVisible();
  const width = page.viewportSize()?.width ?? 0;
  const controls = area
    .locator('a, button, input, textarea')
    .locator('visible=true');
  // Waits, because a page that is still loading can have the area without its controls
  await expect(controls).not.toHaveCount(0);

  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  }
}

/** Presses Tab until the control has the focus, as a person without a mouse does. */
export async function tabTo(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  for (let presses = 0; presses < 40; presses += 1) {
    const isFocused = await control.evaluate(
      (element) => element === document.activeElement,
    );
    if (isFocused === true) {
      return;
    }

    await page.keyboard.press('Tab');
  }

  await expect(control).toBeFocused();
}
