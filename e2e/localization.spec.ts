import { expect, test } from '@playwright/test';

test('account languages persist and default currency does not re-denominate expenses', async ({ page }, testInfo) => {
  const username = `locale_${testInfo.project.name === 'mobile-chrome' ? 'm' : 'd'}_${Date.now()}`;
  await page.goto('/register');
  await page.getByLabel('Имя', { exact: true }).fill('Locale Test User');
  await page.getByLabel('Логин', { exact: true }).fill(username);
  await page.getByLabel(/Пароль/).fill('secure-password');
  await page.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  const vehicleResponse = await page.request.post('/api/vehicles', { data: {
    displayName: 'Семейный тестовый автомобиль', make: 'Test', model: 'Car', year: 2024, currentMileage: 100, mileageUnit: 'km',
  } });
  expect(vehicleResponse.ok()).toBeTruthy();
  const { vehicle } = await vehicleResponse.json();
  const serviceResponse = await page.request.post(`/api/vehicles/${vehicle.id}/records`, { data: {
    performedAt: new Date().toISOString(), mileage: 100, serviceName: 'Старая запись', laborCost: 45, partsCost: 5, currency: 'EUR', planIds: [], observationIds: [],
  } });
  expect(serviceResponse.ok()).toBeTruthy();

  await page.goto('/settings');
  await page.getByLabel('Язык интерфейса').selectOption('pl');
  await expect(page.getByLabel('Язык интерфейса')).toHaveValue('pl');
  await page.getByLabel('Валюта по умолчанию').selectOption('PLN');
  await expect(page.getByLabel('Валюта по умолчанию')).toHaveValue('PLN');
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
  await page.goto('/vehicles');
  await expect(page.getByRole('heading', { name: 'Mój garaż' })).toBeVisible();
  await expect(page.getByText('Семейный тестовый автомобиль', { exact: true })).toBeVisible();

  await page.goto(`/vehicles/${vehicle.id}?tab=records`);
  await page.getByRole('button', { name: 'Dodaj wpis serwisowy' }).click();
  await expect(page.locator('#record-currency')).toHaveValue('PLN');
  await page.getByRole('button', { name: 'Zamknij okno' }).click();

  await page.goto('/settings');
  await expect(page.getByLabel('Domyślna waluta')).toHaveValue('PLN');
  await page.getByLabel('Język interfejsu').selectOption('en');
  await expect(page.getByLabel('Język interfejsu')).toHaveValue('en');
  await page.getByRole('button', { name: 'Zapisz ustawienia' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByLabel('Interface language').selectOption('de');
  await expect(page.getByLabel('Interface language')).toHaveValue('de');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await page.reload();
  await expect(page.getByLabel('Anzeigesprache')).toHaveValue('de');
  await expect(page.getByLabel('Standardwährung')).toHaveValue('PLN');
  await page.goto('/vehicles');
  await expect(page.getByRole('heading', { name: 'Meine Garage' })).toBeVisible();

  const records = await page.request.get(`/api/vehicles/${vehicle.id}/records`);
  expect(records.ok()).toBeTruthy();
  expect(await records.json()).toMatchObject({ serviceRecords: [expect.objectContaining({ serviceName: 'Старая запись', currency: 'EUR' })] });
});
