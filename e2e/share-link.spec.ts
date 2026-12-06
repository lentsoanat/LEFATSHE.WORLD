import { expect, test } from '@playwright/test';

test('a shared URL restores country, metric, projection, camera, and compare', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto(
    '/atlas?country=KEN&metric=population&projection=3d&rx=-20&ry=5&z3=1.60&cmp=KEN,ZAF&panel=compare&region=global'
  );
  await expect(page.getByTestId('atlas-map-canvas')).toHaveAttribute('data-projection', '3d', {
    timeout: 40_000,
  });
  await expect(page.getByTestId('atlas-map-canvas')).toHaveAttribute('data-metric', 'population');
  await expect(page.getByTestId('compare-modal')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('country-drawer')).toBeVisible();
  await expect
    .poll(async () => page.getByTestId('atlas-map-canvas').getAttribute('data-camera-pose'), {
      timeout: 15_000,
    })
    .toContain('3d:-20');
  await page.getByRole('button', { name: 'Close comparison modal' }).click();
  await expect(page.getByTestId('compare-modal')).toHaveCount(0);
  await page.getByTestId('copy-share-link').click();
  await expect(page.getByTestId('share-toast')).toContainText(/copied|shared/i);
  expect(problems, problems.join('\n')).toEqual([]);
});
