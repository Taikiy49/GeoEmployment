export const applicationProgress = page => page.getByRole('navigation', { name: 'Application progress', exact: true });

export const applicationTaskTrigger = page => applicationProgress(page).locator('button[aria-current="step"][aria-haspopup="menu"]');

export async function openApplicationTasks(page) {
  const trigger = applicationTaskTrigger(page);
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  const menu = page.getByRole('menu');
  await menu.waitFor();
  return menu;
}

export async function applicationTask(page, name) {
  const menu = await openApplicationTasks(page);
  return menu.getByRole('menuitem', { name, exact: typeof name === 'string' });
}

export async function selectApplicationTask(page, name) {
  await (await applicationTask(page, name)).click();
  await page.getByRole('menu').waitFor({ state: 'hidden' });
}

export async function inspectApplicationTask(page, name, attribute) {
  const item = await applicationTask(page, name);
  const value = await item.getAttribute(attribute);
  await dismissApplicationTasks(page);
  return value;
}

export async function dismissApplicationTasks(page) {
  await applicationTaskTrigger(page).click();
  await page.getByRole('menu').waitFor({ state: 'hidden' });
}
