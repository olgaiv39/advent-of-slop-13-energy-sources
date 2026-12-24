module.exports = async ({page,assert})=>{
  const preset=page.locator('[data-preset="1"]');
  await preset.click();
  assert.equal(await preset.getAttribute('aria-pressed'),'true');
  await page.locator('#download').click();
  assert.ok(await page.locator('#download-dialog').isVisible());
};
